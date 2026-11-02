<?php

namespace App\Http\Resources\Api\V1;

use App\Models\User;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in driver, with their zone, assigned truck and running shift.
 *
 * @mixin User
 */
class DriverResource extends JsonResource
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
            'email' => $this->email,
            'phone' => $this->phone,
            'role' => $this->role,
            'zone' => $this->zone ? ['id' => $this->zone->id, 'name' => $this->zone->name] : null,
            'truck' => $this->truck ? new TruckResource($this->truck) : null,
            'active_shift' => $this->activeShift ? new ShiftResource($this->activeShift) : null,
            'dispatch' => ['phone' => Settings::get('dispatch_phone')],
        ];
    }
}
