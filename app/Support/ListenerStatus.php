<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;

/**
 * Tracks whether `smart_bin:mqtt-listen` is alive, so a stopped collector never loses data silently.
 */
class ListenerStatus
{
    protected const HEARTBEAT = 'smart_bin.listener.heartbeat';

    protected const LAST_MESSAGE = 'smart_bin.listener.last_message';

    public static function heartbeat(): void
    {
        Cache::forever(self::HEARTBEAT, now()->toIso8601ZuluString());
    }

    public static function messageReceived(): void
    {
        Cache::forever(self::LAST_MESSAGE, now()->toIso8601ZuluString());
    }

    /**
     * @return array{online: bool, heartbeatAt: string|null, lastMessageAt: string|null}
     */
    public static function status(): array
    {
        $heartbeat = Cache::get(self::HEARTBEAT);
        $timeout = (int) Settings::get('listener_offline_minutes');

        return [
            'online' => $heartbeat !== null && CarbonImmutable::parse($heartbeat)->gte(now()->subMinutes($timeout)),
            'heartbeatAt' => $heartbeat,
            'lastMessageAt' => Cache::get(self::LAST_MESSAGE),
        ];
    }
}
