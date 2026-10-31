<?php

namespace App\Events;

use App\Models\Truck;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * A truck on shift sent a new GPS position; the fleet map moves its marker live.
 */
class TruckMoved implements ShouldBroadcastNow
{
    public function __construct(public Truck $truck, public int $shiftId) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('smart_bin');
    }

    public function broadcastAs(): string
    {
        return 'truck.moved';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [...$this->truck->present(), 'shiftId' => $this->shiftId, 'onShift' => true];
    }
}
