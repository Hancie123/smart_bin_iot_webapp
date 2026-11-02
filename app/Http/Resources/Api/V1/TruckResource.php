<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Truck;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Truck
 */
class TruckResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'plate' => $this->plate,
            'active' => $this->active,
            'odometer_km' => $this->odometer_km,
            'position' => $this->last_latitude === null ? null : [
                'latitude' => $this->last_latitude,
                'longitude' => $this->last_longitude,
                'speed_kmh' => $this->last_speed_kmh,
                'heading' => $this->last_heading,
                'recorded_at' => $this->last_position_at?->toIso8601ZuluString(),
            ],
        ];
    }
}
