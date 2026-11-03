<?php

namespace App\Models;

use Database\Factories\BinReadingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['bin_id', 'time', 'distance_cm', 'fill_percent', 'latitude', 'longitude', 'temperature', 'gas_ppm', 'battery', 'rssi', 'tilted'])]
class BinReading extends Model
{
    /** @use HasFactory<BinReadingFactory> */
    use HasFactory;

    public $timestamps = false;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'time' => 'datetime',
            'distance_cm' => 'float',
            'fill_percent' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
            'temperature' => 'float',
            'gas_ppm' => 'float',
            'battery' => 'integer',
            'rssi' => 'integer',
            'tilted' => 'boolean',
        ];
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(Bin::class);
    }
}
