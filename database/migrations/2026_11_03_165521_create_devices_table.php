<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Devices become their own records, so a device can register itself, wait for a bin and be
     * moved between bins. Each bin's token and device details move across unchanged, so devices
     * already flashed with a bin token keep working.
     */
    public function up(): void
    {
        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            // The bin it reports for; null while it waits to be assigned. One device per bin.
            $table->foreignId('bin_id')->nullable()->unique()->constrained()->nullOnDelete();
            // Hardware id a self-registering device sends (e.g. the Pi's serial number).
            $table->string('uid', 64)->nullable()->unique();
            // SHA-256 of its HTTPS token; the token itself is never stored.
            $table->string('token', 64)->nullable()->unique();
            $table->string('name', 64)->nullable();
            $table->string('model', 64)->nullable();
            $table->string('version', 32)->nullable();
            // Fitted sensors: distance, temperature, gas, gps, tilt, battery.
            $table->json('sensors')->nullable();
            $table->string('transport', 8)->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestampTz('seen_at')->nullable();
            $table->timestamps();
        });

        $now = now();
        DB::table('bins')->where(fn ($query) => $query->whereNotNull('device_token')->orWhereNotNull('device_seen_at'))->orderBy('id')->each(function (object $bin) use ($now) {
            DB::table('devices')->insert([
                'bin_id' => $bin->id,
                'token' => $bin->device_token,
                'name' => $bin->device_name,
                'model' => $bin->device_model,
                'version' => $bin->device_version,
                'sensors' => $bin->device_sensors,
                'transport' => $bin->device_transport,
                'ip' => $bin->device_ip,
                'seen_at' => $bin->device_seen_at,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        });

        Schema::table('bins', function (Blueprint $table) {
            $table->dropUnique(['device_token']);
            $table->dropColumn(['device_token', 'device_name', 'device_model', 'device_version', 'device_sensors', 'device_transport', 'device_ip', 'device_seen_at']);
        });
    }

    /**
     * Reverse the migrations. Devices without a bin have nowhere to go back to and are dropped.
     */
    public function down(): void
    {
        Schema::table('bins', function (Blueprint $table) {
            $table->string('device_token', 64)->nullable()->unique()->after('code');
            $table->string('device_name', 64)->nullable()->after('device_token');
            $table->string('device_model', 64)->nullable()->after('device_name');
            $table->string('device_version', 32)->nullable()->after('device_model');
            $table->json('device_sensors')->nullable()->after('device_version');
            $table->string('device_transport', 8)->nullable()->after('device_sensors');
            $table->string('device_ip', 45)->nullable()->after('device_transport');
            $table->timestampTz('device_seen_at')->nullable()->after('device_ip');
        });

        DB::table('devices')->whereNotNull('bin_id')->orderBy('id')->each(function (object $device) {
            DB::table('bins')->where('id', $device->bin_id)->update([
                'device_token' => $device->token,
                'device_name' => $device->name,
                'device_model' => $device->model,
                'device_version' => $device->version,
                'device_sensors' => $device->sensors,
                'device_transport' => $device->transport,
                'device_ip' => $device->ip,
                'device_seen_at' => $device->seen_at,
            ]);
        });

        Schema::dropIfExists('devices');
    }
};
