<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * A shift started or ended; the Drivers page reloads who is on the road.
 */
class FleetChanged implements ShouldBroadcastNow
{
    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('smart_bin');
    }

    public function broadcastAs(): string
    {
        return 'fleet.changed';
    }
}
