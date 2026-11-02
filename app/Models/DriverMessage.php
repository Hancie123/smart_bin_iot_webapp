<?php

namespace App\Models;

use App\Support\DriverPush;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One message in a driver's conversation with dispatch, written by the driver or by an admin.
 */
#[Fillable(['driver_id', 'sender_id', 'from', 'body', 'read_at'])]
class DriverMessage extends Model
{
    public const FROM_DRIVER = 'driver';

    public const FROM_DISPATCH = 'dispatch';

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'read_at' => 'datetime',
        ];
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'driver_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    /**
     * Send a message from dispatch to a driver, with a push notification that opens the
     * conversation in the app.
     */
    public static function fromDispatch(User $driver, User $sender, string $body): self
    {
        $message = self::create(['driver_id' => $driver->id, 'sender_id' => $sender->id, 'from' => self::FROM_DISPATCH, 'body' => $body]);
        DriverPush::message($driver, $message->setRelation('sender', $sender));

        return $message;
    }

    /**
     * @return array<string, mixed>
     */
    public function present(): array
    {
        return [
            'id' => $this->id,
            'body' => $this->body,
            'from' => $this->from,
            'sender_name' => $this->sender?->name,
            'created_at' => $this->created_at->toIso8601ZuluString(),
            'read_at' => $this->read_at?->toIso8601ZuluString(),
        ];
    }
}
