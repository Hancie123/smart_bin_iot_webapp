<?php

namespace App\Models;

use App\Support\FillForecast;
use Carbon\CarbonImmutable;
use Database\Factories\BinCollectionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

/**
 * One emptying of a bin. The sensor sees the fill drop and a driver taps "emptied"; when both
 * happen close together they are the same collection, so it is recorded once with the driver.
 */
#[Fillable(['bin_id', 'user_id', 'shift_id', 'collected_at', 'fill_before', 'source', 'verified'])]
class BinCollection extends Model
{
    /** @use HasFactory<BinCollectionFactory> */
    use HasFactory;

    public const SOURCE_SENSOR = 'sensor';

    public const SOURCE_DRIVER = 'driver';

    /**
     * A fill drop at least this large between two readings counts as the bin being emptied.
     */
    public const EMPTIED_DROP_PERCENT = 30;

    /**
     * A sensor drop and a driver's tap this close together are the same collection.
     */
    public const MATCH_MINUTES = 120;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'collected_at' => 'datetime',
            'fill_before' => 'integer',
            'verified' => 'boolean',
        ];
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(Bin::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    /**
     * The bin's device reported a fill drop big enough to be an emptying. Skipped when a driver
     * already marked it emptied recently, since that record is the proof of the work. Sets the
     * bin's last_emptied_at for the caller to save with the new reading.
     */
    public static function recordFromSensor(Bin $bin, int $fillBefore, ?CarbonImmutable $at = null): ?self
    {
        $at ??= CarbonImmutable::now();

        if (self::recentFor($bin, $at)->exists()) {
            return null;
        }

        $bin->last_emptied_at = $at;
        FillForecast::forget();

        return self::create([
            'bin_id' => $bin->id,
            'collected_at' => $at,
            'fill_before' => $fillBefore,
            'source' => self::SOURCE_SENSOR,
        ]);
    }

    /**
     * A driver marked the bin emptied. Claims a sensor-detected collection from the last couple
     * of hours if there is one, so the same emptying is never counted twice. The driver's shift,
     * when given, records which truck did it.
     */
    public static function markByDriver(Bin $bin, User $driver, ?CarbonImmutable $at = null, ?Shift $shift = null): self
    {
        $at ??= CarbonImmutable::now();
        $existing = self::recentFor($bin, $at)->latest('collected_at')->first();

        FillForecast::forget();

        if ($existing && $existing->user_id === null) {
            $existing->update(['user_id' => $driver->id, 'shift_id' => $shift?->id, 'source' => self::SOURCE_DRIVER, 'verified' => $shift?->visited($bin)]);

            return $existing;
        }

        if ($existing) {
            return $existing;
        }

        return DB::transaction(function () use ($bin, $driver, $at, $shift) {
            $bin->forceFill(['last_emptied_at' => $at])->save();

            return self::create([
                'bin_id' => $bin->id,
                'user_id' => $driver->id,
                'shift_id' => $shift?->id,
                'verified' => $shift?->visited($bin),
                'collected_at' => $at,
                'fill_before' => $bin->fill_percent,
                'source' => self::SOURCE_DRIVER,
            ]);
        });
    }

    /**
     * @return Builder<self>
     */
    protected static function recentFor(Bin $bin, CarbonImmutable $at)
    {
        return self::where('bin_id', $bin->id)
            ->whereBetween('collected_at', [$at->subMinutes(self::MATCH_MINUTES), $at->addMinutes(self::MATCH_MINUTES)]);
    }
}
