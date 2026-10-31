<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * A sensor reading just arrived from MQTT; open dashboards update live.
 */
class SensorActivity implements ShouldBroadcastNow
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(public string $kind, public array $payload) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('smart_bin');
    }

    public function broadcastAs(): string
    {
        return 'sensor.activity';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return ['kind' => $this->kind, ...$this->payload, 'at' => now()->toIso8601ZuluString()];
    }
}
