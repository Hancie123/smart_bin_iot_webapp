<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * Devices that published under a code no bin has: kept for an admin to approve by adding the
 * bin, instead of being registered automatically. Only a short list is kept, so a flood of
 * made-up codes cannot grow it.
 */
class UnknownDevices
{
    public const LIMIT = 20;

    protected const CACHE_KEY = 'smart_bin.unknown_devices';

    public static function seen(string $code): void
    {
        $devices = Cache::get(self::CACHE_KEY, []);
        $now = now()->toIso8601ZuluString();

        $devices[$code] = [
            'code' => $code,
            'firstSeenAt' => $devices[$code]['firstSeenAt'] ?? $now,
            'lastSeenAt' => $now,
            'messages' => ($devices[$code]['messages'] ?? 0) + 1,
        ];

        uasort($devices, fn (array $a, array $b) => strcmp($b['lastSeenAt'], $a['lastSeenAt']));

        Cache::forever(self::CACHE_KEY, array_slice($devices, 0, self::LIMIT, preserve_keys: true));
    }

    /**
     * Most recently seen first.
     *
     * @return list<array{code: string, firstSeenAt: string, lastSeenAt: string, messages: int}>
     */
    public static function all(): array
    {
        return array_values(Cache::get(self::CACHE_KEY, []));
    }

    public static function forget(string $code): void
    {
        $devices = Cache::get(self::CACHE_KEY, []);
        unset($devices[$code]);

        Cache::forever(self::CACHE_KEY, $devices);
    }
}
