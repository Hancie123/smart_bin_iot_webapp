<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password', 'role'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Admins manage users, rooms and settings; carers also act on alerts; family members only view.
     */
    public const ROLE_ADMIN = 'admin';

    public const ROLE_CARER = 'carer';

    public const ROLE_FAMILY = 'family';

    public const ROLES = [self::ROLE_ADMIN, self::ROLE_CARER, self::ROLE_FAMILY];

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

    public function isAdmin(): bool
    {
        return $this->role === self::ROLE_ADMIN;
    }

    /**
     * Whether the user may acknowledge and resolve alerts.
     */
    public function canRespond(): bool
    {
        return in_array($this->role, [self::ROLE_ADMIN, self::ROLE_CARER], true);
    }
}
