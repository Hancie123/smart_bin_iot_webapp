<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'phone', 'password', 'role', 'zone_id'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Admins manage users and settings; drivers empty bins and act on alerts; viewers only look.
     */
    public const ROLE_ADMIN = 'admin';

    public const ROLE_DRIVER = 'driver';

    public const ROLE_VIEWER = 'viewer';

    public const ROLES = [self::ROLE_ADMIN, self::ROLE_DRIVER, self::ROLE_VIEWER];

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

    /**
     * The truck assigned to this driver, if any.
     */
    public function truck(): HasOne
    {
        return $this->hasOne(Truck::class, 'driver_id');
    }

    public function shifts(): HasMany
    {
        return $this->hasMany(Shift::class);
    }

    public function activeShift(): HasOne
    {
        return $this->hasOne(Shift::class)->whereNull('ended_at');
    }

    /**
     * The driver's conversation with dispatch.
     */
    public function messages(): HasMany
    {
        return $this->hasMany(DriverMessage::class, 'driver_id');
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(DriverMessage::class, 'driver_id')->latestOfMany();
    }

    public function isDriver(): bool
    {
        return $this->role === self::ROLE_DRIVER;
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
