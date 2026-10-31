<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Support\FillForecast;
use App\Support\RoadRouter;
use App\Support\RoutePlanner;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RouteController extends Controller
{
    /**
     * Collection route planning: every bin at or over the fill threshold (optionally also bins
     * forecast to be full soon), in a short driving order from the depot or the driver's
     * position, with Google Maps links and a printable stop list.
     */
    public function index(Request $request, RoutePlanner $planner): Response
    {
        $input = $request->validate([
            'threshold' => ['nullable', 'integer', 'between:0,100'],
            'zone' => ['nullable', 'integer'],
            'type' => ['nullable', Rule::in(Bin::WASTE_TYPES)],
            'soon' => ['nullable', 'boolean'],
            'return' => ['nullable', 'boolean'],
            'lat' => ['nullable', 'numeric', 'between:-90,90', 'required_with:lng'],
            'lng' => ['nullable', 'numeric', 'between:-180,180', 'required_with:lat'],
        ]);

        $filters = [
            'threshold' => (int) ($input['threshold'] ?? Settings::get('route_fill_threshold')),
            'zone' => isset($input['zone']) ? (int) $input['zone'] : null,
            'type' => $input['type'] ?? null,
            'soon' => (bool) ($input['soon'] ?? false),
            'return' => (bool) ($input['return'] ?? true),
            'lat' => isset($input['lat']) ? (float) $input['lat'] : null,
            'lng' => isset($input['lng']) ? (float) $input['lng'] : null,
        ];

        $forecasts = FillForecast::all();
        $bins = self::due(
            Bin::with('zone:id,name')
                ->when($filters['zone'], fn ($q, $zone) => $q->where('zone_id', $zone))
                ->when($filters['type'], fn ($q, $type) => $q->where('waste_type', $type))
                ->get(),
            $filters['threshold'],
            $filters['soon'] ? (float) Settings::get('forecast_alert_hours') : null,
            $forecasts,
        );

        $start = $filters['lat'] !== null
            ? ['latitude' => $filters['lat'], 'longitude' => $filters['lng'], 'label' => 'Your location']
            : self::depot();

        return Inertia::render('Routes', [
            'filters' => $filters,
            'depot' => self::depot(),
            'zones' => ZoneController::options(),
            'wasteTypes' => Bin::WASTE_TYPES,
            'forecastHours' => (float) Settings::get('forecast_alert_hours'),
            ...self::round($planner, $bins, $start, $filters['return'], $forecasts),
        ]);
    }

    /**
     * Bins that need collecting: at or over the threshold, or (when given a horizon) forecast
     * to be full within that many hours.
     *
     * @param  Collection<int, Bin>  $bins
     * @param  array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>  $forecasts
     * @return Collection<int, Bin>
     */
    public static function due(Collection $bins, int $threshold, ?float $withinHours, array $forecasts): Collection
    {
        return $bins->filter(function (Bin $bin) use ($threshold, $withinHours, $forecasts) {
            if ($bin->fill_percent !== null && $bin->fill_percent >= $threshold) {
                return true;
            }

            $hours = $forecasts[$bin->id]['hoursToFull'] ?? null;

            return $withinHours !== null && $hours !== null && $hours <= $withinHours;
        })->values();
    }

    /**
     * The planned round for the given bins: stops in driving order with the distance of each
     * leg, bins that cannot be routed for lack of a location, totals and Google Maps links.
     * Past the planner's stop limit the fullest bins go on this round and the rest are only
     * counted, for the next one.
     *
     * @param  Collection<int, Bin>  $bins
     * @param  array{latitude: float, longitude: float, label: string}|null  $start
     * @param  array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>  $forecasts
     * @return array<string, mixed>
     */
    public static function round(RoutePlanner $planner, Collection $bins, ?array $start, bool $returnToStart, array $forecasts): array
    {
        [$located, $unlocated] = $bins->partition(fn (Bin $bin) => $bin->latitude !== null && $bin->longitude !== null);
        $deferred = max(0, $located->count() - RoutePlanner::MAX_STOPS);
        $located = $deferred > 0
            ? $located->sortByDesc('fill_percent')->take(RoutePlanner::MAX_STOPS)->values()
            : $located->values();

        $plan = $planner->plan(
            $start ? [$start['latitude'], $start['longitude']] : null,
            $located->map(fn (Bin $bin) => [$bin->latitude, $bin->longitude])->all(),
            $returnToStart,
        );

        $stops = collect($plan['order'])->map(fn (int $index, int $position) => [
            ...BinController::present($located[$index], $forecasts),
            'stop' => $position + 1,
            'legMetres' => (int) round($plan['legs'][$position]),
        ]);

        $points = $stops->map(fn (array $stop) => [$stop['latitude'], $stop['longitude']])->all();
        if ($start) {
            $origin = [$start['latitude'], $start['longitude']];
            $points = [$origin, ...$points, ...($returnToStart && $points ? [$origin] : [])];
        }

        // Real road distance and driving time to each stop, when an OSRM server is configured.
        // Leg i ends at stop i when the round has a start, else at stop i + 1.
        $road = RoadRouter::route($points);
        if ($road) {
            $offset = $start ? 0 : -1;
            $elapsed = 0;
            $stops = $stops->map(function (array $stop, int $position) use ($road, $offset, &$elapsed) {
                $leg = $road['legs'][$position + $offset] ?? ['metres' => 0, 'seconds' => 0];
                $elapsed += $leg['seconds'];

                return [...$stop, 'roadLegMetres' => $leg['metres'], 'roadLegSeconds' => $leg['seconds'], 'etaSeconds' => $elapsed];
            });
        }

        return [
            'road' => $road,
            'start' => $start,
            'returnToStart' => $start !== null && $returnToStart,
            'stops' => $stops->all(),
            'unlocated' => $unlocated->map(fn (Bin $bin) => BinController::present($bin, $forecasts))->values()->all(),
            'deferred' => $deferred,
            'totalMetres' => (int) round($plan['totalMetres']),
            'returnMetres' => (int) round($plan['returnMetres']),
            'mapsLinks' => RoutePlanner::mapsLinks($points),
        ];
    }

    /**
     * @return array{latitude: float, longitude: float, label: string}|null
     */
    public static function depot(): ?array
    {
        $depot = Settings::depot();

        return $depot ? ['latitude' => $depot[0], 'longitude' => $depot[1], 'label' => Settings::get('depot_name') ?: 'Depot'] : null;
    }
}
