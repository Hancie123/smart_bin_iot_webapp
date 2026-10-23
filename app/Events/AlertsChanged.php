<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * Alerts were acknowledged or resolved; open dashboards refresh their alert counts.
 */
class AlertsChanged implements ShouldBroadcastNow
{
    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('carelink');
    }

    public function broadcastAs(): string
    {
        return 'alerts.changed';
    }
}
