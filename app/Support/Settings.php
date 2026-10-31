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

        // Notifications.
        'notify_min_severity' => 'warning',
        'notify_emails' => [],
        'telegram_bot_token' => null,
        'telegram_chat_id' => null,

        // Daily summary report.
        'daily_report_enabled' => false,
        'daily_report_time' => '08:00',
        'daily_report_emails' => [],

        // Data retention in days; 0 keeps data forever.
        'retention_days' => 0,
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

        Cache::forget(self::CACHE_KEY);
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
}
