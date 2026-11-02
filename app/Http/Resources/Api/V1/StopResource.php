<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A bin as the driver app shows it: where it is, how full and smelly, and links that hand the
 * drive over to Google Maps or Waze for voice turn-by-turn. Wraps the array from
 * BinController::present(), plus `stop` and `legMetres` when it is part of a round.
 *
 * @property array<string, mixed> $resource
 */
class StopResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $bin = $this->resource;
        $located = $bin['latitude'] !== null && $bin['longitude'] !== null;

        return [
            'stop' => $bin['stop'] ?? null,
            'leg_metres' => $bin['legMetres'] ?? null,
            'road_leg_metres' => $bin['roadLegMetres'] ?? null,
            'road_leg_seconds' => $bin['roadLegSeconds'] ?? null,
            'eta_seconds' => $bin['etaSeconds'] ?? null,
            'visited' => $bin['visited'] ?? null,
            'id' => $bin['id'],
            'code' => $bin['code'],
            'name' => $bin['name'],
            'address' => $bin['address'],
            'zone' => $bin['zoneName'],
            'waste_type' => $bin['wasteType'],
            'latitude' => $bin['latitude'],
            'longitude' => $bin['longitude'],
            'fill_percent' => $bin['fillPercent'],
            'fill_level' => $bin['fillLevel'],
            'full_at' => $bin['fullAt'],
            'odour_level' => $bin['odourLevel'],
            'temperature' => $bin['temperature'],
            'tilted' => $bin['tilted'],
            'last_seen_at' => $bin['lastSeenAt'],
            'last_emptied_at' => $bin['lastEmptiedAt'],
            'battery' => $bin['battery'] ?? null,
            'online' => $bin['online'] ?? null,
            'navigation' => $located ? self::navigation($bin['latitude'], $bin['longitude']) : null,
        ];
    }

    /**
     * Deep links that open turn-by-turn driving directions to the point.
     *
     * @return array{google_maps: string, waze: string}
     */
    public static function navigation(float $latitude, float $longitude): array
    {
        $point = sprintf('%.6f,%.6f', $latitude, $longitude);

        return [
            'google_maps' => 'https://www.google.com/maps/dir/?'.http_build_query(['api' => 1, 'destination' => $point, 'travelmode' => 'driving', 'dir_action' => 'navigate']),
            'waze' => 'https://waze.com/ul?'.http_build_query(['ll' => $point, 'navigate' => 'yes']),
        ];
    }
}
