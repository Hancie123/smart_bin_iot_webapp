<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A break during a shift. The driver app stops sharing its location until the break ends.
 */
#[Fillable(['shift_id', 'started_at', 'ended_at'])]
class ShiftBreak extends Model
{
    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    /**
     * How long the break lasted, or has lasted so far.
     */
    public function seconds(): int
    {
        return (int) $this->started_at->diffInSeconds($this->ended_at ?? now(), absolute: true);
    }
}
