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
}
