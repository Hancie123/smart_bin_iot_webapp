<?php

namespace App\Models;

use Database\Factories\BinVisitFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The truck stopped next to a bin during a shift, detected from its GPS track. It is what
 * proves an "Emptied" tap happened at the bin.
 */
#[Fillable(['shift_id', 'bin_id', 'arrived_at', 'distance_m'])]
class BinVisit extends Model
{
    /** @use HasFactory<BinVisitFactory> */
    use HasFactory;

    /**
     * A stop this close to a bin counts as being at it.
     */
    public const RADIUS_METRES = 30;

    /**
     * Slower than this (metres per second) counts as stopped; about 7 km/h.
     */
    public const STOPPED_SPEED = 2.0;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'arrived_at' => 'datetime',
            'distance_m' => 'integer',
        ];
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(Bin::class);
    }
}
