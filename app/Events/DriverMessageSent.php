<?php

namespace App\Events;

use App\Models\DriverMessage;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * Pushed to open dashboards when a driver writes to dispatch, so the inbox updates at once.
 */
class DriverMessageSent implements ShouldBroadcastNow
{
    public function __construct(public DriverMessage $message) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('smart_bin');
    }

    public function broadcastAs(): string
    {
        return 'driver.message';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'driverId' => $this->message->driver_id,
            'from' => $this->message->from,
            'sender' => $this->message->sender?->name,
            'body' => $this->message->body,
        ];
    }
}
