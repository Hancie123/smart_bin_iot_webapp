<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * HTTPS requests turned away for a missing or unknown device token, by address, so an admin
 * can spot a sensor flashed with the wrong or an old token. The token itself is never kept,
 * and only a short list is, so a flood of bad requests cannot grow it.
 */
class RejectedDevices
{
    public const LIMIT = 20;

    protected const CACHE_KEY = 'smart_bin.rejected_devices';

    public static function seen(string $ip, bool $hadToken, ?string $userAgent): void
    {
        $devices = Cache::get(self::CACHE_KEY, []);
        $now = now()->toIso8601ZuluString();

        $devices[$ip] = [
            'ip' => $ip,
            'reason' => $hadToken ? 'Unknown or replaced token' : 'No token sent',
            'userAgent' => $userAgent === null ? null : mb_substr($userAgent, 0, 120),
            'firstSeenAt' => $devices[$ip]['firstSeenAt'] ?? $now,
            'lastSeenAt' => $now,
            'attempts' => ($devices[$ip]['attempts'] ?? 0) + 1,
        ];

        uasort($devices, fn (array $a, array $b) => strcmp($b['lastSeenAt'], $a['lastSeenAt']));

        Cache::forever(self::CACHE_KEY, array_slice($devices, 0, self::LIMIT, preserve_keys: true));
    }

    /**
     * Most recently seen first.
     *
     * @return list<array{ip: string, reason: string, userAgent: string|null, firstSeenAt: string, lastSeenAt: string, attempts: int}>
     */
    public static function all(): array
    {
        return array_values(Cache::get(self::CACHE_KEY, []));
    }

    public static function forget(string $ip): void
    {
        $devices = Cache::get(self::CACHE_KEY, []);
        unset($devices[$ip]);

        Cache::forever(self::CACHE_KEY, $devices);
    }
}
