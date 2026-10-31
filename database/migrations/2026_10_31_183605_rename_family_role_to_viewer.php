<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Read-only accounts were called "family" from the care app this grew out of.
        DB::table('users')->where('role', 'family')->update(['role' => 'viewer']);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('users')->where('role', 'viewer')->update(['role' => 'family']);
    }
};
