<?php

namespace App\Http\Controllers\Api\V1;

use App\Events\FleetChanged;
use App\Http\Controllers\Controller;
use App\Http\Controllers\RouteController;
use App\Http\Resources\Api\V1\ShiftResource;
use App\Models\Shift;
use App\Support\AlertEngine;
use App\Support\Audit;
use App\Support\DriverRound;
use App\Support\RoutePlanner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ShiftController extends Controller
{
    /**
     * Positions accepted in one upload; the app sends what it buffered while offline in chunks.
     */
    public const MAX_POSITIONS = 500;

    /**
     * Start a shift in the driver's assigned truck, with the walk-around vehicle check. Calling
     * it again returns the running shift. A problem in the check raises an alert for admins.
     */
    public function start(Request $request, RoutePlanner $planner, AlertEngine $alerts): JsonResponse
    {
        $data = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'checklist' => ['nullable', 'array', 'max:'.count(Shift::CHECKLIST_ITEMS)],
            'checklist.*.item' => ['required', 'distinct', Rule::in(Shift::CHECKLIST_ITEMS)],
            'checklist.*.ok' => ['required', 'boolean'],
            'checklist.*.note' => ['nullable', 'string', 'max:500'],
        ]);
        $checklist = $this->checklist($data['checklist'] ?? null);
        $position = Arr::only($data, ['latitude', 'longitude']);

        $driver = $request->user();
        $running = $driver->activeShift()->exists();

        // The route plan is worked out first (it may call the road router), so the transaction
        // only holds the truck lock for the quick writes.
        $shift = DB::transaction(function () use ($driver, $running, $checklist) {
            $shift = Shift::start($driver);

            if (! $running) {
                $shift->update(['checklist' => $checklist]);
                $problems = array_map(fn (array $entry) => Shift::CHECKLIST_LABELS[$entry['item']], $shift->checklistProblems());
                Audit::log(
                    'shift.started',
                    "Started a shift in {$shift->truck->name} ({$shift->truck->plate})".($problems ? '; vehicle check problems: '.implode(', ', $problems) : ''),
                    ['shift_id' => $shift->id],
                );
            }

            return $shift;
        });

        if (! $running) {
            rescue(fn () => $this->snapshotPlan($shift, $planner, $position));

            if ($shift->checklistProblems()) {
                rescue(fn () => $alerts->run());
            }
        }

        return (new ShiftResource($shift->loadCount('collections')))->response()->setStatusCode($running ? 200 : 201);
    }

    /**
     * End the shift with the driver's fuel and odometer log. Every field is optional, so a
     * driver signing out can still close the shift.
     */
    public function end(Request $request): ShiftResource
    {
        $shift = $this->running($request);
        $log = $request->validate([
            'odometer_km' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'fuel_level' => ['nullable', Rule::in(Shift::FUEL_LEVELS)],
            'fuel_litres' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $last = $shift->truck->odometer_km;
        if (isset($log['odometer_km']) && $last !== null && $log['odometer_km'] < $last) {
            throw ValidationException::withMessages(['odometer_km' => "The odometer reading is lower than the last one ({$last} km)."]);
        }

        DB::transaction(function () use ($shift, $log) {
            $shift->end($log);
            Audit::log('shift.ended', "Ended a shift in {$shift->truck->name} after ".round($shift->distance_metres / 1000, 1).' km', ['shift_id' => $shift->id]);
        });

        return new ShiftResource($shift->load(['truck', 'breaks'])->loadCount(['collections', 'reports']));
    }

    /**
     * Pause the running shift. The app stops sharing the truck's location until the break ends.
     * Calling it again while on a break changes nothing.
     */
    public function startBreak(Request $request): ShiftResource
    {
        $shift = $this->running($request);

        if (! $shift->activeBreak) {
            DB::transaction(function () use ($shift) {
                $shift->setRelation('activeBreak', $shift->startBreak());
                Audit::log('shift.break_started', "Started a break in {$shift->truck->name}", ['shift_id' => $shift->id]);
            });
            rescue(function () {
                broadcast(new FleetChanged);
            }, report: false);
        }

        return new ShiftResource($shift->loadCount('collections'));
    }

    public function endBreak(Request $request): ShiftResource
    {
        $shift = $this->running($request);

        if ($shift->activeBreak) {
            DB::transaction(function () use ($shift) {
                $shift->endBreak();
                Audit::log('shift.break_ended', "Ended a break in {$shift->truck->name} after ".round($shift->activeBreak->seconds() / 60).' min', ['shift_id' => $shift->id]);
            });
            $shift->unsetRelation('activeBreak');
            rescue(function () {
                broadcast(new FleetChanged);
            }, report: false);
        }

        return new ShiftResource($shift->loadCount('collections'));
    }

    /**
     * The vehicle check as stored: each item once, and a note for every problem.
     *
     * @param  list<array{item: string, ok: bool, note?: string|null}>|null  $entries
     * @return list<array{item: string, ok: bool, note: string|null}>|null
     *
     * @throws ValidationException when a problem has no note
     */
    protected function checklist(?array $entries): ?array
    {
        if (! $entries) {
            return null;
        }

        foreach ($entries as $index => $entry) {
            if (! filter_var($entry['ok'], FILTER_VALIDATE_BOOLEAN) && blank($entry['note'] ?? null)) {
                throw ValidationException::withMessages(["checklist.{$index}.note" => 'Describe the problem with the '.strtolower(Shift::CHECKLIST_LABELS[$entry['item']]).'.']);
            }
        }

        return array_map(fn (array $entry) => [
            'item' => $entry['item'],
            'ok' => filter_var($entry['ok'], FILTER_VALIDATE_BOOLEAN),
            'note' => filled($entry['note'] ?? null) ? trim($entry['note']) : null,
        ], array_values($entries));
    }

    /**
     * GPS fixes from the phone while the shift runs, oldest or newest first, possibly late.
     */
    public function positions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'positions' => ['required', 'array', 'min:1', 'max:'.self::MAX_POSITIONS],
            'positions.*.latitude' => ['required', 'numeric', 'between:-90,90'],
            'positions.*.longitude' => ['required', 'numeric', 'between:-180,180'],
            'positions.*.recorded_at' => ['required', 'date'],
            'positions.*.speed' => ['nullable', 'numeric', 'min:-1', 'max:100'],
            'positions.*.heading' => ['nullable', 'numeric', 'min:-1', 'max:360'],
            'positions.*.accuracy' => ['nullable', 'numeric', 'min:0', 'max:100000'],
        ]);

        $shift = $this->running($request);
        $stored = $shift->recordPositions($data['positions']);

        return response()->json([
            'stored' => $stored,
            'distance_metres' => $shift->fresh()->distance_metres,
        ]);
    }

    /**
     * Keep the round as planned at the start of the shift, so the shift history can compare it
     * with the route actually driven.
     *
     * @param  array{latitude?: float, longitude?: float}  $position
     */
    protected function snapshotPlan(Shift $shift, RoutePlanner $planner, array $position): void
    {
        $depot = RouteController::depot();
        $start = isset($position['latitude'])
            ? ['latitude' => (float) $position['latitude'], 'longitude' => (float) $position['longitude'], 'label' => 'Shift start']
            : $depot;

        $round = DriverRound::for($shift->driver);
        $plan = RouteController::round($planner, $round['due'], $start, $depot !== null, $round['forecasts']);

        $shift->update([
            'planned_route' => [
                'start' => $start,
                'end' => $start && $depot ? $depot : null,
                'stops' => array_map(fn (array $stop) => [
                    'id' => $stop['id'],
                    'name' => $stop['name'],
                    'stop' => $stop['stop'],
                    'latitude' => $stop['latitude'],
                    'longitude' => $stop['longitude'],
                ], $plan['stops']),
                'geometry' => $plan['road']['geometry'] ?? null,
            ],
            'planned_metres' => $plan['road']['metres'] ?? $plan['totalMetres'],
        ]);
    }

    protected function running(Request $request): Shift
    {
        return $request->user()->activeShift()->first()
            ?? throw ValidationException::withMessages(['shift' => 'You have no shift running. Start one first.']);
    }
}
