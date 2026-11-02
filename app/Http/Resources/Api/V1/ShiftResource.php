<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Shift
 */
class ShiftResource extends JsonResource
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
            'truck_id' => $this->truck_id,
            'started_at' => $this->started_at->toIso8601ZuluString(),
            'ended_at' => $this->ended_at?->toIso8601ZuluString(),
            'distance_metres' => $this->distance_metres,
            'planned_metres' => $this->planned_metres,
            'duration_seconds' => (int) $this->started_at->diffInSeconds($this->ended_at ?? now(), absolute: true),
            'bins_emptied' => $this->whenCounted('collections'),
            'truck' => $this->whenLoaded('truck', fn () => ['id' => $this->truck->id, 'name' => $this->truck->name, 'plate' => $this->truck->plate]),
            'break_started_at' => $this->ended_at ? null : $this->activeBreak?->started_at->toIso8601ZuluString(),
            'break_seconds' => $this->whenLoaded('breaks', fn () => $this->breakSeconds()),
            'breaks_count' => $this->whenLoaded('breaks', fn () => $this->breaks->count()),
            'reports_count' => $this->whenCounted('reports'),
            'checklist' => $this->checklist,
            'odometer_start_km' => $this->odometer_start_km,
            'odometer_km' => $this->odometer_km,
            'fuel_level' => $this->fuel_level,
            'fuel_litres' => $this->fuel_litres,
            'end_note' => $this->end_note,
        ];
    }
}
