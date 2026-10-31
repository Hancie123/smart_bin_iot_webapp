<?php

namespace App\Models;

use Database\Factories\ZoneFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An area bins are grouped into (a ward, the market, a campus), with its own team that hears
 * about that area's alerts.
 */
#[Fillable(['name', 'notify_emails', 'telegram_chat_id'])]
class Zone extends Model
{
    /** @use HasFactory<ZoneFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'notify_emails' => 'array',
        ];
    }

    public function bins(): HasMany
    {
        return $this->hasMany(Bin::class);
    }

    public function drivers(): HasMany
    {
        return $this->hasMany(User::class)->where('role', User::ROLE_DRIVER);
    }
}
