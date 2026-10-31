<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class AdminSeeder extends Seeder
{
    /**
     * Create (or update) the admin account from ADMIN_* environment values. When no
     * ADMIN_PASSWORD is set, a new admin gets a random password printed once, and an
     * existing admin keeps the password it already has.
     */
    public function run(): void
    {
        $email = env('ADMIN_EMAIL', 'admin@smartbin.local');
        $password = env('ADMIN_PASSWORD');
        $admin = User::firstOrNew(['email' => $email]);
        $generated = blank($password) && ! $admin->exists;

        if ($generated) {
            $password = Str::password(16, symbols: false);
        }

        $admin->name = env('ADMIN_NAME', 'Smart Bin Admin');
        $admin->role = User::ROLE_ADMIN;
        $admin->email_verified_at ??= now();

        if (filled($password)) {
            $admin->password = $password;
        }

        $admin->save();

        $this->command?->info("Admin account ready: {$email}");

        if ($generated) {
            $this->command?->warn("Generated password (shown once, set ADMIN_PASSWORD to choose your own): {$password}");
        }
    }
}
