<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['device_id', 'type', 'room_id', 'battery', 'link_quality', 'last_seen_at'])]
class Sensor extends Model
{
    public const TYPE_ZIGBEE_MOTION = 'zigbee_motion';

    public const TYPE_IR_MOTION = 'ir_motion';

    public const TYPE_ENVIRONMENT = 'environment';

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'battery' => 'integer',
            'link_quality' => 'integer',
            'last_seen_at' => 'datetime',
        ];
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function motionEvents(): HasMany
    {
        return $this->hasMany(MotionEvent::class);
    }

    public function environmentReadings(): HasMany
    {
        return $this->hasMany(EnvironmentReading::class);
    }

    /**
     * Find a sensor by device id, registering it on first sight.
     */
    public static function register(string $deviceId, string $type): self
    {
        return static::firstOrCreate(['device_id' => $deviceId], ['type' => $type]);
    }
}
