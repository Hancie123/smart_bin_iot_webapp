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

    protected const ZIGBEE_BRIDGE = 'smart_bin.zigbee.bridge';

    protected const ZIGBEE_AVAILABILITY = 'smart_bin.zigbee.availability.';

    public static function heartbeat(): void
    {
        Cache::forever(self::HEARTBEAT, now()->toIso8601ZuluString());
    }

    public static function messageReceived(): void
    {
        Cache::forever(self::LAST_MESSAGE, now()->toIso8601ZuluString());
    }

    /**
     * zigbee2mqtt's own bridge state ("online"/"offline"), retained on its bridge/state topic.
     */
    public static function zigbeeBridge(string $state): void
    {
        Cache::forever(self::ZIGBEE_BRIDGE, $state);
    }

    public static function zigbeeBridgeState(): ?string
    {
        return Cache::get(self::ZIGBEE_BRIDGE);
    }

    /**
     * Per-device availability, published by zigbee2mqtt when its availability feature is enabled.
     */
    public static function zigbeeAvailability(string $deviceId, string $state): void
    {
        Cache::forever(self::ZIGBEE_AVAILABILITY.$deviceId, $state);
    }

    public static function zigbeeAvailabilityState(string $deviceId): ?string
    {
        return Cache::get(self::ZIGBEE_AVAILABILITY.$deviceId);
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
