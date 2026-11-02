<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An SOS or an incident a driver reported from the road, with the truck's position. It shows
 * as an open alert for admins until resolved.
 */
#[Fillable(['user_id', 'shift_id', 'truck_id', 'kind', 'note', 'latitude', 'longitude', 'accuracy_m', 'recorded_at'])]
class Incident extends Model
{
    public const KIND_SOS = 'sos';

    public const KINDS = [self::KIND_SOS, 'accident', 'breakdown', 'injury', 'road_blocked', 'threat', 'other'];

    /**
     * Kinds that are raised as critical alerts: someone may be hurt or in danger.
     */
    public const URGENT = [self::KIND_SOS, 'accident', 'injury', 'threat'];

    public const LABELS = [
        'sos' => 'SOS',
        'accident' => 'Accident',
        'breakdown' => 'Breakdown',
        'injury' => 'Injury',
        'road_blocked' => 'Road blocked',
        'threat' => 'Threat or abuse',
        'other' => 'Incident',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'accuracy_m' => 'integer',
            'recorded_at' => 'datetime',
            'resolved_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function truck(): BelongsTo
    {
        return $this->belongsTo(Truck::class);
    }

    public function resolvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeOpen(Builder $query): void
    {
        $query->whereNull('resolved_at');
    }

    public function label(): string
    {
        return self::LABELS[$this->kind] ?? ucfirst($this->kind);
    }

    /**
     * @return array<string, mixed>
     */
    public function present(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'note' => $this->note,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'accuracy_m' => $this->accuracy_m,
            'recorded_at' => $this->recorded_at?->toIso8601ZuluString(),
            'created_at' => $this->created_at->toIso8601ZuluString(),
            'resolved_at' => $this->resolved_at?->toIso8601ZuluString(),
        ];
    }
}
