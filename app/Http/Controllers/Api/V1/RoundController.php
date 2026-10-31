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
