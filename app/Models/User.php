<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password', 'role', 'zone_id'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Admins manage users and settings; drivers empty bins and act on alerts; family members only view.
     */
    public const ROLE_ADMIN = 'admin';

    public const ROLE_DRIVER = 'driver';

    public const ROLE_FAMILY = 'family';

    public const ROLES = [self::ROLE_ADMIN, self::ROLE_DRIVER, self::ROLE_FAMILY];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    /**
     * The zone whose bins a driver collects; none means every bin.
     */
    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class);
    }

    public function collections(): HasMany
    {
        return $this->hasMany(BinCollection::class);
    }

    public function isAdmin(): bool
    {
        return $this->role === self::ROLE_ADMIN;
    }

    /**
     * Whether the user may acknowledge and resolve alerts and mark bins emptied.
     */
    public function canRespond(): bool
    {
        return in_array($this->role, [self::ROLE_ADMIN, self::ROLE_DRIVER], true);
    }
}
