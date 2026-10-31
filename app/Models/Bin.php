<?php

namespace App\Models;

use App\Support\Settings;
use Carbon\CarbonImmutable;
use Database\Factories\BinFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'name', 'address', 'depth_cm', 'latitude', 'longitude', 'distance_cm', 'fill_percent', 'temperature', 'gas_ppm', 'last_seen_at'])]
class Bin extends Model
{
    /** @use HasFactory<BinFactory> */
    use HasFactory;

    public const FILL_OK = 'ok';

    public const FILL_NEARLY_FULL = 'nearly_full';

    public const FILL_FULL = 'full';

    public const ODOUR_FRESH = 'fresh';

    public const ODOUR_MODERATE = 'moderate';

    public const ODOUR_STRONG = 'strong';

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'depth_cm' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
            'distance_cm' => 'float',
            'fill_percent' => 'integer',
            'temperature' => 'float',
            'gas_ppm' => 'float',
            'last_seen_at' => 'datetime',
        ];
    }

    public function readings(): HasMany
    {
        return $this->hasMany(BinReading::class);
    }

    /**
     * Find a bin by the code its device publishes under, registering it on first sight.
     */
    public static function register(string $code): self
    {
        return static::firstOrCreate(['code' => $code], ['name' => $code]);
    }

    /**
     * Fill level from the ultrasonic distance: an empty bin reads its full depth, a full one
     * reads close to zero.
     */
    public static function fillFromDistance(float $distanceCm, int $depthCm): int
    {
        if ($depthCm <= 0) {
            return 0;
        }

        return (int) round(max(0, min(100, ($depthCm - $distanceCm) / $depthCm * 100)));
    }

    /**
     * ok, nearly_full or full against the configured thresholds; null before the first reading.
     */
    public static function fillLevel(?int $fillPercent): ?string
    {
        return match (true) {
            $fillPercent === null => null,
            $fillPercent >= (int) Settings::get('bin_full_percent') => self::FILL_FULL,
            $fillPercent >= (int) Settings::get('bin_nearly_full_percent') => self::FILL_NEARLY_FULL,
            default => self::FILL_OK,
        };
    }

    /**
     * Odour from the gas sensor, with heat raising a moderate reading to strong, since warm
     * rubbish smells more and decays faster. Temperature alone never signals an odour.
     */
    public static function odourLevel(?float $gasPpm, ?float $temperature): ?string
    {
        if ($gasPpm === null) {
            return null;
        }

        $level = match (true) {
            $gasPpm >= (float) Settings::get('odour_strong_ppm') => 2,
            $gasPpm >= (float) Settings::get('odour_moderate_ppm') => 1,
            default => 0,
        };

        if ($level === 1 && $temperature !== null && $temperature >= (float) Settings::get('odour_hot_temperature')) {
            $level = 2;
        }

        return [self::ODOUR_FRESH, self::ODOUR_MODERATE, self::ODOUR_STRONG][$level];
    }

    /**
     * Whether the bin's device has reported within the offline window.
     */
    public function isOnline(?CarbonImmutable $now = null): bool
    {
        return $this->last_seen_at !== null
            && $this->last_seen_at->gte(($now ?? CarbonImmutable::now())->subMinutes((int) Settings::get('bin_offline_minutes')));
    }
}
