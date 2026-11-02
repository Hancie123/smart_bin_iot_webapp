<?php

namespace App\Models;

use Database\Factories\TruckFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['name', 'plate', 'driver_id', 'active', 'odometer_km'])]
class Truck extends Model
{
    /** @use HasFactory<TruckFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
            'odometer_km' => 'float',
            'last_latitude' => 'float',
            'last_longitude' => 'float',
            'last_speed_kmh' => 'float',
            'last_heading' => 'integer',
            'last_position_at' => 'datetime',
        ];
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'driver_id');
    }

    public function shifts(): HasMany
    {
        return $this->hasMany(Shift::class);
    }

    public function activeShift(): HasOne
    {
        return $this->hasOne(Shift::class)->whereNull('ended_at');
    }

    /**
     * The truck as the fleet map and driver app show it.
     *
     * @return array<string, mixed>
     */
    public function present(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'plate' => $this->plate,
            'active' => $this->active,
            'driverId' => $this->driver_id,
            'driverName' => $this->relationLoaded('driver') ? $this->driver?->name : null,
            'onShift' => $this->relationLoaded('activeShift') ? $this->activeShift !== null : null,
            'latitude' => $this->last_latitude,
            'longitude' => $this->last_longitude,
            'speedKmh' => $this->last_speed_kmh,
            'heading' => $this->last_heading,
            'positionAt' => $this->last_position_at?->toIso8601ZuluString(),
        ];
    }
}
