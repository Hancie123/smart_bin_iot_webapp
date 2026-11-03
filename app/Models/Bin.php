<?php

namespace App\Models;

use App\Support\RoutePlanner;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Database\Factories\BinFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['zone_id', 'code', 'name', 'waste_type', 'address', 'depth_cm', 'latitude', 'longitude', 'home_latitude', 'home_longitude', 'distance_cm', 'fill_percent', 'temperature', 'gas_ppm', 'battery', 'rssi', 'tilted', 'last_seen_at', 'last_emptied_at'])]
#[Hidden(['device_token'])]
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

    public const WASTE_GENERAL = 'general';

    public const WASTE_RECYCLING = 'recycling';

    public const WASTE_ORGANIC = 'organic';

    public const WASTE_GLASS = 'glass';

    public const WASTE_TYPES = [self::WASTE_GENERAL, self::WASTE_RECYCLING, self::WASTE_ORGANIC, self::WASTE_GLASS];

    /**
     * The sensors a device can say it has fitted, and the reading field each one fills.
     */
    public const DEVICE_SENSORS = [
        'distance' => 'distance_cm',
        'temperature' => 'temperature',
        'gas' => 'gas_ppm',
        'gps' => 'latitude',
        'tilt' => 'tilted',
        'battery' => 'battery',
    ];

    /**
     * A fitted sensor counts as silent when none of this many latest readings has its value.
     */
    public const SENSOR_STATUS_READINGS = 5;

    /**
     * Device codes are part of the MQTT topic: letters, numbers, dashes and underscores only.
     */
    public const CODE_PATTERN = '/^[A-Za-z0-9_-]{1,64}$/';

    /**
     * The stored fill is the median of this many latest readings, so one bad echo (an open lid
     * or a hand over the sensor) neither counts as an emptying nor flips the full alert.
     */
    public const FILL_SMOOTHING_READINGS = 3;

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
            'home_latitude' => 'float',
            'home_longitude' => 'float',
            'distance_cm' => 'float',
            'fill_percent' => 'integer',
            'temperature' => 'float',
            'gas_ppm' => 'float',
            'battery' => 'integer',
            'rssi' => 'integer',
            'tilted' => 'boolean',
            'last_seen_at' => 'datetime',
            'last_emptied_at' => 'datetime',
            'device_sensors' => 'array',
            'device_seen_at' => 'datetime',
        ];
    }

    /**
     * Each known sensor and whether it is working: `reporting` when a recent reading has its
     * value, `silent` when the device says it is fitted but none does (usually a loose wire),
     * `not_fitted` when the device lists its sensors without it, and `unknown` when the device
     * never said which sensors it has and nothing came in.
     *
     * @return list<array{key: string, status: string}>
     */
    public function sensorStatuses(): array
    {
        $recent = $this->readings()->latest('time')->latest('id')->limit(self::SENSOR_STATUS_READINGS)->get();
        $fitted = $this->device_sensors;

        return array_map(function (string $key, string $field) use ($recent, $fitted) {
            $status = match (true) {
                $recent->contains(fn (BinReading $reading) => $reading->{$field} !== null) => 'reporting',
                $fitted === null => 'unknown',
                in_array($key, $fitted, true) => 'silent',
                default => 'not_fitted',
            };

            return ['key' => $key, 'status' => $status];
        }, array_keys(self::DEVICE_SENSORS), self::DEVICE_SENSORS);
    }

    public function readings(): HasMany
    {
        return $this->hasMany(BinReading::class);
    }

    public function collections(): HasMany
    {
        return $this->hasMany(BinCollection::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(BinReport::class);
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class);
    }

    /**
     * Give the bin a new HTTPS device token, replacing any earlier one. Only its hash is kept,
     * so the returned token has to be copied into the firmware now.
     */
    public function issueDeviceToken(): string
    {
        $token = Str::random(48);

        $this->forceFill(['device_token' => hash('sha256', $token)])->save();

        return $token;
    }

    /**
     * The bin whose device sent this bearer token.
     */
    public static function forDeviceToken(string $token): ?self
    {
        return $token === '' ? null : static::firstWhere('device_token', hash('sha256', $token));
    }

    public static function isValidCode(string $code): bool
    {
        return preg_match(self::CODE_PATTERN, $code) === 1;
    }

    /**
     * The bin a device publishes for. Unknown codes are never registered automatically, since
     * anyone who can reach the broker could otherwise create bins; an admin adds them.
     */
    public static function forDevice(string $code): ?self
    {
        return self::isValidCode($code) ? static::firstWhere('code', $code) : null;
    }

    /**
     * The median of the latest fill readings, oldest first; with an even count the lower middle,
     * so an unconfirmed jump never reads as fuller than the bin is.
     *
     * @param  list<int>  $fills
     */
    public static function smoothedFill(array $fills): ?int
    {
        if ($fills === []) {
            return null;
        }

        sort($fills);

        return $fills[intdiv(count($fills) - 1, 2)];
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
     * Odour from the gas sensor, made worse by heat and by how long the rubbish has sat since the
     * bin was last emptied, since warm, old rubbish smells more and decays faster. Heat and age
     * only worsen a smell that is already there: neither alone is an odour.
     */
    public static function odourLevel(?float $gasPpm, ?float $temperature, string $wasteType = self::WASTE_GENERAL, ?float $hoursSinceEmptied = null): ?string
    {
        return self::odour($gasPpm, $temperature, $wasteType, $hoursSinceEmptied)['level'];
    }

    /**
     * The odour level plus a 0-100 score that ranks bins within a level: gas against the strong
     * threshold for most of it, then heat, then time since emptying (counting double for
     * organic waste, which rots where other rubbish just sits).
     *
     * @return array{level: ?string, score: ?int}
     */
    public static function odour(?float $gasPpm, ?float $temperature, string $wasteType = self::WASTE_GENERAL, ?float $hoursSinceEmptied = null): array
    {
        if ($gasPpm === null) {
            return ['level' => null, 'score' => null];
        }

        [$moderatePpm, $strongPpm] = self::odourThresholds($wasteType);
        $hotFrom = (float) Settings::get('odour_hot_temperature');
        $staleAfter = max(1, (float) Settings::get('odour_stale_hours'));
        $hot = $temperature !== null && $temperature >= $hotFrom;
        $stale = $hoursSinceEmptied !== null && $hoursSinceEmptied >= $staleAfter;

        $level = match (true) {
            $gasPpm >= $strongPpm => 2,
            $gasPpm >= $moderatePpm => 1,
            default => 0,
        };

        if ($level === 1 && ($hot || $stale)) {
            $level = 2;
        }

        $heat = $temperature === null ? 0 : max(0, min(1, ($temperature - ($hotFrom - 10)) / 10));
        $age = $hoursSinceEmptied === null ? 0 : min(1, $hoursSinceEmptied / $staleAfter) * ($wasteType === self::WASTE_ORGANIC ? 1 : 0.5);
        $score = (int) round(min(100, 70 * min(1.3, $gasPpm / $strongPpm) / 1.3 + 15 * $heat + 15 * $age));

        return ['level' => [self::ODOUR_FRESH, self::ODOUR_MODERATE, self::ODOUR_STRONG][$level], 'score' => $score];
    }

    /**
     * Moderate and strong gas thresholds in ppm; organic bins have their own, lower ones.
     *
     * @return array{0: float, 1: float}
     */
    public static function odourThresholds(string $wasteType): array
    {
        return $wasteType === self::WASTE_ORGANIC
            ? [(float) Settings::get('organic_odour_moderate_ppm'), (float) Settings::get('organic_odour_strong_ppm')]
            : [(float) Settings::get('odour_moderate_ppm'), (float) Settings::get('odour_strong_ppm')];
    }

    /**
     * This bin's odour right now, from its latest reading and when it was last emptied.
     *
     * @return array{level: ?string, score: ?int}
     */
    public function currentOdour(?CarbonImmutable $now = null): array
    {
        return self::odour($this->gas_ppm, $this->temperature, $this->waste_type ?? self::WASTE_GENERAL, $this->hoursSinceEmptied($now));
    }

    public function hoursSinceEmptied(?CarbonImmutable $now = null): ?float
    {
        return $this->last_emptied_at === null ? null : $this->last_emptied_at->diffInMinutes($now ?? CarbonImmutable::now(), absolute: true) / 60;
    }

    /**
     * Whether the bin's device has reported within the offline window.
     */
    /**
     * Whether the device in this bin has been in touch recently, by reading or check-in, with
     * the same window as the bin's own offline rule.
     */
    public function deviceIsOnline(?CarbonImmutable $now = null): bool
    {
        return $this->device_seen_at !== null
            && $this->device_seen_at->gte(($now ?? CarbonImmutable::now())->subMinutes((int) Settings::get('bin_offline_minutes')));
    }

    public function isOnline(?CarbonImmutable $now = null): bool
    {
        return $this->last_seen_at !== null
            && $this->last_seen_at->gte(($now ?? CarbonImmutable::now())->subMinutes((int) Settings::get('bin_offline_minutes')));
    }

    /**
     * How far the latest GPS fix is from where the bin belongs, in metres; null without both.
     */
    public function metresFromHome(): ?int
    {
        if ($this->latitude === null || $this->home_latitude === null) {
            return null;
        }

        return (int) round(RoutePlanner::metres($this->home_latitude, $this->home_longitude, $this->latitude, $this->longitude));
    }

    /**
     * Whether the bin is further from home than the configured distance: stolen or misplaced.
     */
    public function hasMoved(): bool
    {
        return ($this->metresFromHome() ?? 0) > (int) Settings::get('bin_moved_metres');
    }

    public function hasLowBattery(): bool
    {
        return $this->battery !== null && $this->battery <= (int) Settings::get('battery_low_percent');
    }

    /**
     * good, fair or weak from the radio's RSSI in dBm; null when the device does not send one.
     */
    public static function signalLevel(?int $rssi): ?string
    {
        return match (true) {
            $rssi === null => null,
            $rssi >= -70 => 'good',
            $rssi >= -85 => 'fair',
            default => 'weak',
        };
    }
}
