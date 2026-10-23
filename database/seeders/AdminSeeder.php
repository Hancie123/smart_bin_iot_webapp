<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class AdminSeeder extends Seeder
{
    /**
     * Create (or update) the admin account from ADMIN_* environment values. When no
     * ADMIN_PASSWORD is set, a random one is generated and printed once.
     */
    public function run(): void
    {
        $email = env('ADMIN_EMAIL', 'admin@carelink.local');
        $password = env('ADMIN_PASSWORD');
        $generated = blank($password);

        if ($generated) {
            $password = Str::password(16, symbols: false);
        }

        User::updateOrCreate(
            ['email' => $email],
            [
                'name' => env('ADMIN_NAME', 'CareLink Admin'),
                'password' => $password,
                'email_verified_at' => now(),
            ],
        );

        $this->command?->info("Admin account ready: {$email}");

        if ($generated) {
            $this->command?->warn("Generated password (shown once, set ADMIN_PASSWORD to choose your own): {$password}");
        }
    }
}
