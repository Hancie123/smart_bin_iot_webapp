<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Admin-editable configuration stored in the settings table, with code defaults for every key.
 */
class Settings
{
    public const DEFAULTS = [
        // Local clock used for dates and times, exports and the daily report.
        'timezone' => 'UTC',

        // How long the MQTT collector may be silent before data collection counts as stopped.
        'listener_offline_minutes' => 3,

        // Smart bins: fill thresholds, MQ-series gas thresholds (ppm), and when heat makes odour worse.
        'bin_nearly_full_percent' => 75,
        'bin_full_percent' => 90,
        'odour_moderate_ppm' => 600.0,
        'odour_strong_ppm' => 1000.0,
        'odour_hot_temperature' => 30.0,
        'bin_offline_minutes' => 30,

        // Organic bins smell sooner, and any bin left this long since emptying smells worse.
        'organic_odour_moderate_ppm' => 400.0,
        'organic_odour_strong_ppm' => 700.0,
        'odour_stale_hours' => 48,

        // Fire risk: a hot bin, or a sharp temperature rise, together with a gas spike.
        'fire_temperature' => 60.0,
        'fire_temperature_rise' => 15.0,

        // The number the driver app's "Call dispatch" and SOS fallback dial.
        'dispatch_phone' => null,

        // Device health: low battery and how far a bin may drift from home before it counts as moved.
        'battery_low_percent' => 20,
        'bin_moved_metres' => 50,

        // Fill prediction: warn this many hours before a bin is expected to be full.
        'forecast_alert_hours' => 12,

        // Collection routes: bins at or above this fill are picked up, starting from the depot.
        'route_fill_threshold' => 75,
        'depot_name' => null,
        'depot_latitude' => null,
        'depot_longitude' => null,

        // Notifications.
        'notify_min_severity' => 'warning',
        'notify_emails' => [],
        'telegram_bot_token' => null,
        'telegram_chat_id' => null,

        // Daily summary report.
        'daily_report_enabled' => false,
        'daily_report_time' => '08:00',
        'daily_report_emails' => [],

        // Data retention in days; 0 keeps data forever. Bins report every few seconds, so a
        // limit is the default to stop bin_readings growing without end.
        'retention_days' => 90,
    ];

    /**
     * Keys never sent to the browser.
     */
    public const SECRET = ['telegram_bot_token'];

    protected const CACHE_KEY = 'smart_bin.settings';

    /**
     * @return array<string, mixed>
     */
    public static function all(): array
    {
        $stored = Cache::rememberForever(self::CACHE_KEY, fn () => DB::table('settings')
            ->pluck('value', 'key')
            ->map(fn ($value) => json_decode($value, true))
            ->all());

        return array_replace(self::DEFAULTS, array_intersect_key($stored, self::DEFAULTS));
    }

    public static function get(string $key): mixed
    {
        return self::all()[$key] ?? null;
    }

    /**
     * @param  array<string, mixed>  $values
     */
    public static function set(array $values): void
    {
        $now = now();

        foreach (array_intersect_key($values, self::DEFAULTS) as $key => $value) {
            DB::table('settings')->updateOrInsert(
                ['key' => $key],
                ['value' => json_encode(self::cast($key, $value)), 'updated_at' => $now, 'created_at' => $now],
            );
        }

        // After commit, so a request reading settings meanwhile cannot cache the old values again.
        DB::afterCommit(fn () => Cache::forget(self::CACHE_KEY));
    }

    /**
     * Settings safe to share with every signed-in user's browser.
     *
     * @return array<string, mixed>
     */
    public static function public(): array
    {
        return array_diff_key(self::all(), array_flip(self::SECRET), [
            'notify_emails' => true,
            'daily_report_emails' => true,
            'telegram_chat_id' => true,
        ]);
    }

    /**
     * Store values with the same type as their default (form input arrives as strings).
     */
    protected static function cast(string $key, mixed $value): mixed
    {
        return match (gettype(self::DEFAULTS[$key])) {
            'integer' => (int) $value,
            'double' => (float) $value,
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOL),
            'array' => array_values(array_filter((array) $value, 'filled')),
            default => blank($value) ? null : (string) $value,
        };
    }

    public static function timezone(): string
    {
        return self::get('timezone');
    }

    /**
     * Where collection rounds start and end, as [latitude, longitude]; null until set.
     *
     * @return array{0: float, 1: float}|null
     */
    public static function depot(): ?array
    {
        $latitude = self::get('depot_latitude');
        $longitude = self::get('depot_longitude');

        return is_numeric($latitude) && is_numeric($longitude) ? [(float) $latitude, (float) $longitude] : null;
    }
}
