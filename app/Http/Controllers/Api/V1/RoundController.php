<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\BinController as WebBinController;
use App\Http\Controllers\CollectionController;
use App\Http\Controllers\Controller;
use App\Http\Controllers\RouteController;
use App\Http\Resources\Api\V1\StopResource;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Support\Audit;
use App\Support\DriverRound;
use App\Support\RoadRouter;
use App\Support\RoutePlanner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class RoundController extends Controller
{
    /**
     * Today's round in driving order from where the truck is now: the bins in the driver's
     * zone that need emptying, the next stop with navigation links, and Google Maps links for
     * the whole route. The app calls it again after each stop to re-plan from the new position.
     */
    public function __invoke(Request $request, RoutePlanner $planner): JsonResponse
    {
        $input = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'waste_type' => ['nullable', Rule::in(Bin::WASTE_TYPES)],
        ]);

        $driver = $request->user()->load(['zone', 'truck']);
        $round = DriverRound::for($driver, $input['waste_type'] ?? null);
        $depot = RouteController::depot();
        $truck = $driver->truck;

        $start = match (true) {
            isset($input['latitude']) => ['latitude' => (float) $input['latitude'], 'longitude' => (float) $input['longitude'], 'label' => 'Your location'],
            $truck?->last_latitude !== null => ['latitude' => $truck->last_latitude, 'longitude' => $truck->last_longitude, 'label' => $truck->name],
            default => $depot,
        };

        // From the truck's position the round ends back at the depot to tip the load.
        $plan = RouteController::round($planner, $round['due'], $start, $depot !== null, $round['forecasts']);

        // Bins the truck has already been seen stopped at this shift.
        $visited = $driver->activeShift()->first()?->visits()->pluck('bin_id')->flip() ?? collect();
        $stops = StopResource::collection(array_map(fn (array $stop) => [...$stop, 'visited' => $visited->has($stop['id'])], $plan['stops']))->resolve($request);

        return response()->json([
            'zone' => $driver->zone?->only('id', 'name'),
            'threshold_percent' => $round['threshold'],
            'start' => $start,
            'depot' => $depot,
            'next_stop' => $stops[0] ?? null,
            'stops' => $stops,
            'unlocated' => StopResource::collection($plan['unlocated'])->resolve($request),
            'deferred' => $plan['deferred'] ?? 0,
            'total_metres' => $plan['totalMetres'],
            'return_metres' => $plan['returnMetres'],
            'maps_links' => $plan['mapsLinks'],
            // Road distance, driving time and the road-following line, when OSRM is configured.
            'road' => $plan['road'],
            'emptied_today' => $round['emptied']->map(fn (BinCollection $collection) => CollectionController::present($collection))->all(),
        ]);
    }

    /**
     * One bin's details, for the stop screen.
     */
    public function bin(Bin $bin, Request $request): StopResource
    {
        $this->authorizeZone($request, $bin);

        return new StopResource(WebBinController::present($bin->load('zone:id,name')));
    }

    /**
     * Directions from the truck to one bin for the app's own navigation screen: the road route
     * with turn-by-turn steps when OSRM is configured, otherwise a straight line so the app can
     * still point the way and count down the distance.
     */
    public function directions(Bin $bin, Request $request): JsonResponse
    {
        $this->authorizeZone($request, $bin);

        $from = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        abort_if($bin->latitude === null || $bin->longitude === null, 422, 'This bin has no GPS position yet.');

        $start = [(float) $from['latitude'], (float) $from['longitude']];
        $end = [(float) $bin->latitude, (float) $bin->longitude];
        $road = RoadRouter::directions($start, $end);

        return response()->json([
            'road' => $road !== null,
            'metres' => $road['metres'] ?? (int) round(RoutePlanner::metres($start[0], $start[1], $end[0], $end[1])),
            'seconds' => $road['seconds'] ?? null,
            'geometry' => $road['geometry'] ?? [$start, $end],
            'steps' => $road['steps'] ?? [],
            'destination' => ['id' => $bin->id, 'name' => $bin->name, 'address' => $bin->address, 'latitude' => $end[0], 'longitude' => $end[1]],
        ]);
    }

    /**
     * The driver emptied the bin. Linked to the running shift, so the log shows which truck did it.
     */
    public function collect(Bin $bin, Request $request): JsonResponse
    {
        $this->authorizeZone($request, $bin);
        $driver = $request->user();

        $collection = DB::transaction(function () use ($bin, $driver) {
            $collection = BinCollection::markByDriver($bin, $driver, shift: $driver->activeShift()->first());
            Audit::log('bin.emptied', "Marked {$bin->name} ({$bin->code}) emptied from the driver app", ['bin_id' => $bin->id, 'collection_id' => $collection->id]);

            return $collection;
        });

        // Not seen stopped at the bin: still recorded, but flagged for the admin to check.
        $message = $collection->verified === false ? 'Marked emptied, but your truck was not seen at this bin, so it is flagged for review.' : 'Marked emptied.';

        return response()->json([
            'message' => $message,
            'verified' => $collection->verified,
            'collection' => CollectionController::present($collection->load('user:id,name')),
        ], 201);
    }

    protected function authorizeZone(Request $request, Bin $bin): void
    {
        $zone = $request->user()->zone_id;
        abort_if($zone !== null && $bin->zone_id !== $zone, 403, 'This bin is not in your zone.');
    }
}
