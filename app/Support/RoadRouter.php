<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Road distances, driving times and the road-following line for a planned round, from an
 * OSRM server (OSRM_URL). Stop order still comes from RoutePlanner; this only replaces the
 * straight lines between stops with real roads. Without OSRM_URL, or when the server cannot
 * be reached, rounds fall back to straight-line distances.
 */
class RoadRouter
{
    protected const CACHE_SECONDS = 300;

    public static function enabled(): bool
    {
        return filled(config('services.osrm.url'));
    }

    /**
     * The road route through the points in order.
     *
     * @param  list<array{0: float, 1: float}>  $points  [latitude, longitude] each
     * @return array{metres: int, seconds: int, legs: list<array{metres: int, seconds: int}>, geometry: list<array{0: float, 1: float}>}|null
     */
    public static function route(array $points): ?array
    {
        if (! self::enabled() || count($points) < 2) {
            return null;
        }

        // OSRM takes longitude,latitude pairs.
        $coordinates = implode(';', array_map(fn (array $point) => sprintf('%.6f,%.6f', $point[1], $point[0]), $points));
        $key = 'smart_bin.osrm.'.md5($coordinates);

        if ($cached = Cache::get($key)) {
            return $cached;
        }

        $response = rescue(
            fn () => Http::timeout(8)->acceptJson()->get(rtrim(config('services.osrm.url'), '/')."/route/v1/driving/{$coordinates}", [
                'overview' => 'full',
                'geometries' => 'geojson',
                'steps' => 'false',
            ]),
            null,
            report: false,
        );

        if (! $response?->ok() || $response->json('code') !== 'Ok') {
            return null;
        }

        $route = $response->json('routes.0');
        $result = [
            'metres' => (int) round($route['distance']),
            'seconds' => (int) round($route['duration']),
            'legs' => array_map(fn (array $leg) => ['metres' => (int) round($leg['distance']), 'seconds' => (int) round($leg['duration'])], $route['legs']),
            'geometry' => array_map(fn (array $point) => [round($point[1], 6), round($point[0], 6)], $route['geometry']['coordinates']),
        ];

        Cache::put($key, $result, self::CACHE_SECONDS);

        return $result;
    }

    /**
     * Turn-by-turn driving directions between two points, for in-app navigation.
     *
     * @param  array{0: float, 1: float}  $from  [latitude, longitude]
     * @param  array{0: float, 1: float}  $to  [latitude, longitude]
     * @return array{metres: int, seconds: int, geometry: list<array{0: float, 1: float}>, steps: list<array{instruction: string, name: string, type: string, modifier: ?string, metres: int, seconds: int, location: array{0: float, 1: float}}>}|null
     */
    public static function directions(array $from, array $to): ?array
    {
        if (! self::enabled()) {
            return null;
        }

        $coordinates = sprintf('%.6f,%.6f;%.6f,%.6f', $from[1], $from[0], $to[1], $to[0]);

        $response = rescue(
            fn () => Http::timeout(8)->acceptJson()->get(rtrim(config('services.osrm.url'), '/')."/route/v1/driving/{$coordinates}", [
                'overview' => 'full',
                'geometries' => 'geojson',
                'steps' => 'true',
            ]),
            null,
            report: false,
        );

        if (! $response?->ok() || $response->json('code') !== 'Ok') {
            return null;
        }

        $route = $response->json('routes.0');

        return [
            'metres' => (int) round($route['distance']),
            'seconds' => (int) round($route['duration']),
            'geometry' => array_map(fn (array $point) => [round($point[1], 6), round($point[0], 6)], $route['geometry']['coordinates']),
            'steps' => array_map(fn (array $step) => [
                'instruction' => self::instruction($step['maneuver']['type'], $step['maneuver']['modifier'] ?? null, $step['name'] ?? ''),
                'name' => $step['name'] ?? '',
                'type' => $step['maneuver']['type'],
                'modifier' => $step['maneuver']['modifier'] ?? null,
                'metres' => (int) round($step['distance']),
                'seconds' => (int) round($step['duration']),
                'location' => [round($step['maneuver']['location'][1], 6), round($step['maneuver']['location'][0], 6)],
            ], $route['legs'][0]['steps'] ?? []),
        ];
    }

    /**
     * A driver-facing instruction for an OSRM maneuver, e.g. "Turn left onto High Street".
     */
    public static function instruction(string $type, ?string $modifier, string $road): string
    {
        $onto = $road !== '' ? " onto {$road}" : '';
        $on = $road !== '' ? " on {$road}" : '';
        $direction = $modifier === 'uturn' ? 'U-turn' : $modifier;

        return match ($type) {
            'depart' => 'Head out'.$on,
            'arrive' => 'Arrive at the bin',
            'roundabout', 'rotary', 'roundabout turn' => 'Take the roundabout'.$onto,
            'merge' => 'Merge'.$onto,
            'fork' => 'Keep '.($direction ?? 'straight').' at the fork'.$onto,
            'on ramp' => 'Take the ramp'.$onto,
            'off ramp' => 'Take the exit'.$onto,
            'end of road' => 'At the end of the road, turn '.($direction ?? 'straight').$onto,
            'continue', 'new name' => 'Continue'.$on,
            default => match ($direction) {
                null, 'straight' => 'Continue straight'.$onto,
                'U-turn' => 'Make a U-turn'.$onto,
                default => 'Turn '.$direction.$onto,
            },
        };
    }
}
