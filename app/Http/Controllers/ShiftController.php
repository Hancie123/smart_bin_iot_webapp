<?php

namespace App\Http\Controllers;

use App\Models\BinCollection;
use App\Models\BinVisit;
use App\Models\Shift;
use App\Models\ShiftBreak;
use App\Models\Truck;
use App\Models\TruckPosition;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ShiftController extends Controller
{
    /**
     * Points of the driven track sent to the map; longer shifts are thinned evenly.
     */
    protected const TRACK_POINTS = 2000;

    /**
     * Every shift, newest first: who drove what, for how long and how far, and what they emptied.
     */
    public function index(Request $request): Response
    {
        $filters = [
            'driver' => $request->integer('driver') ?: null,
            'truck' => $request->integer('truck') ?: null,
        ];

        $shifts = Shift::with(['driver:id,name', 'truck:id,name,plate'])
            ->withCount(['collections', 'visits', 'collections as unverified_count' => fn ($q) => $q->where('verified', false)])
            ->when($filters['driver'], fn ($q, $driver) => $q->where('user_id', $driver))
            ->when($filters['truck'], fn ($q, $truck) => $q->where('truck_id', $truck))
            ->latest('started_at')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (Shift $shift) => self::summary($shift));

        return Inertia::render('Shifts', [
            // One shift's details for the side panel, only when it is opened.
            'selected' => Inertia::optional(fn () => ($shift = Shift::find($request->integer('shift'))) ? self::detail($shift) : null),
            'shifts' => $shifts,
            'filters' => $filters,
            'drivers' => User::where('role', User::ROLE_DRIVER)->orderBy('name')->get(['id', 'name']),
            'trucks' => Truck::orderBy('name')->get(['id', 'name']),
        ]);
    }

    /**
     * One shift: the route planned at its start against the GPS track actually driven, where
     * the truck stopped at bins, and what was emptied.
     */
    public function show(Shift $shift): Response
    {
        return Inertia::render('Shifts/Show', self::detail($shift));
    }

    /**
     * @return array{shift: array<string, mixed>, track: mixed, visits: mixed, collections: mixed, vehicle: array<string, mixed>, breaks: mixed}
     */
    protected static function detail(Shift $shift): array
    {
        $shift->load(['driver:id,name', 'truck:id,name,plate'])->loadCount(['collections', 'visits', 'collections as unverified_count' => fn ($q) => $q->where('verified', false)]);

        $total = $shift->positions()->count();
        $every = max(1, (int) ceil($total / self::TRACK_POINTS));
        $track = $shift->positions()
            ->where('accuracy_m', '<=', Shift::MAX_ACCURACY_METRES)
            ->orderBy('time')
            ->get(['time', 'latitude', 'longitude'])
            ->filter(fn ($point, int $index) => $index % $every === 0)
            ->map(fn (TruckPosition $point) => [$point->latitude, $point->longitude])
            ->values();

        return [
            'shift' => [...self::summary($shift), 'plannedRoute' => $shift->planned_route],
            'track' => $track,
            'visits' => $shift->visits()->with('bin:id,name,code,latitude,longitude')->orderBy('arrived_at')->get()->map(fn (BinVisit $visit) => [
                'binId' => $visit->bin_id,
                'name' => $visit->bin?->name,
                'code' => $visit->bin?->code,
                'latitude' => $visit->bin?->latitude,
                'longitude' => $visit->bin?->longitude,
                'arrivedAt' => $visit->arrived_at->toIso8601ZuluString(),
                'distanceM' => $visit->distance_m,
            ]),
            'collections' => $shift->collections()->with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])->orderBy('collected_at')->get()
                ->map(fn (BinCollection $collection) => CollectionController::present($collection)),
            'vehicle' => [
                'checklist' => array_map(fn (array $entry) => [...$entry, 'label' => Shift::CHECKLIST_LABELS[$entry['item']] ?? $entry['item']], $shift->checklist ?? []),
                'odometerStartKm' => $shift->odometer_start_km,
                'odometerKm' => $shift->odometer_km,
                'fuelLevel' => $shift->fuel_level,
                'fuelLitres' => $shift->fuel_litres,
                'endNote' => $shift->end_note,
            ],
            'breaks' => $shift->breaks()->orderBy('started_at')->get()->map(fn (ShiftBreak $break) => [
                'startedAt' => $break->started_at->toIso8601ZuluString(),
                'endedAt' => $break->ended_at?->toIso8601ZuluString(),
                'minutes' => (int) round($break->seconds() / 60),
            ]),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected static function summary(Shift $shift): array
    {
        $end = $shift->ended_at ?? now();
        $planned = collect($shift->planned_route['stops'] ?? []);

        return [
            'id' => $shift->id,
            'driver' => $shift->driver?->name,
            'truck' => $shift->truck ? "{$shift->truck->name} · {$shift->truck->plate}" : null,
            'truckId' => $shift->truck_id,
            'startedAt' => $shift->started_at->toIso8601ZuluString(),
            'endedAt' => $shift->ended_at?->toIso8601ZuluString(),
            'minutes' => (int) $shift->started_at->diffInMinutes($end, absolute: true),
            'distanceMetres' => $shift->distance_metres,
            'plannedMetres' => $shift->planned_metres,
            'plannedStops' => $planned->count(),
            'emptied' => $shift->collections_count,
            'visited' => $shift->visits_count,
            'unverified' => $shift->unverified_count,
        ];
    }
}
