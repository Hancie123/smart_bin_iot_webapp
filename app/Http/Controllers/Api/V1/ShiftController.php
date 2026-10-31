<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Controllers\RouteController;
use App\Http\Resources\Api\V1\ShiftResource;
use App\Models\Shift;
use App\Support\Audit;
use App\Support\DriverRound;
use App\Support\RoutePlanner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ShiftController extends Controller
{
    /**
     * Positions accepted in one upload; the app sends what it buffered while offline in chunks.
     */
    public const MAX_POSITIONS = 500;

    /**
     * Start a shift in the driver's assigned truck. Calling it again returns the running shift.
     */
    public function start(Request $request, RoutePlanner $planner): JsonResponse
    {
        $position = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
        ]);

        $driver = $request->user();
        $running = $driver->activeShift()->exists();

        // The route plan is worked out first (it may call the road router), so the transaction
        // only holds the truck lock for the quick writes.
        $shift = DB::transaction(function () use ($driver, $running) {
            $shift = Shift::start($driver);

            if (! $running) {
                Audit::log('shift.started', "Started a shift in {$shift->truck->name} ({$shift->truck->plate})", ['shift_id' => $shift->id]);
            }

            return $shift;
        });

        if (! $running) {
            rescue(fn () => $this->snapshotPlan($shift, $planner, $position));
        }

        return (new ShiftResource($shift->loadCount('collections')))->response()->setStatusCode($running ? 200 : 201);
    }

    public function end(Request $request): ShiftResource
    {
        $shift = $this->running($request);

        DB::transaction(function () use ($shift) {
            $shift->end();
            Audit::log('shift.ended', "Ended a shift in {$shift->truck->name} after ".round($shift->distance_metres / 1000, 1).' km', ['shift_id' => $shift->id]);
        });

        return new ShiftResource($shift->loadCount('collections'));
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
