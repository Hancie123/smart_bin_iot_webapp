<?php

namespace App\Events;

use App\Models\Alert;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * Pushed to open dashboards so a new alert shows as a toast and browser notification at once.
 */
class AlertRaised implements ShouldBroadcastNow
{
    public function __construct(public Alert $alert) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('smart_bin');
    }

    public function broadcastAs(): string
    {
        return 'alert.raised';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->alert->id,
            'severity' => $this->alert->severity,
            'title' => $this->alert->title,
            'message' => $this->alert->message,
        ];
    }
}
