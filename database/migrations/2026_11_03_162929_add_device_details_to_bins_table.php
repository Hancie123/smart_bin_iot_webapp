<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('bins', function (Blueprint $table) {
            // What the device in this bin says it is, from the `device` block of its latest message.
            $table->string('device_name', 64)->nullable()->after('device_token');
            $table->string('device_model', 64)->nullable()->after('device_name');
            $table->string('device_version', 32)->nullable()->after('device_model');
            // The sensors it has fitted: distance, temperature, gas, gps, tilt, battery.
            $table->json('device_sensors')->nullable()->after('device_version');
            // https or mqtt, and the address an HTTPS device last posted from.
            $table->string('device_transport', 8)->nullable()->after('device_sensors');
            $table->string('device_ip', 45)->nullable()->after('device_transport');
            // Any contact, including check-ins without sensor values; last_seen_at stays readings only.
            $table->timestampTz('device_seen_at')->nullable()->after('device_ip');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('bins', function (Blueprint $table) {
            $table->dropColumn(['device_name', 'device_model', 'device_version', 'device_sensors', 'device_transport', 'device_ip', 'device_seen_at']);
        });
    }
};
