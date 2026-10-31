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
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('sensor_id');
        });

        Schema::dropIfExists('environment_readings');
        Schema::dropIfExists('motion_events');
        Schema::dropIfExists('sensors');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::create('sensors', function (Blueprint $table) {
            $table->id();
            $table->string('device_id')->unique();
            $table->string('type');
            $table->unsignedTinyInteger('battery')->nullable();
            $table->unsignedSmallInteger('link_quality')->nullable();
            $table->timestampTz('last_seen_at')->nullable();
            $table->timestamps();
        });

        Schema::create('motion_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sensor_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('time');
            $table->boolean('occupancy');

            $table->index(['sensor_id', 'time']);
            $table->index('time');
        });

        Schema::create('environment_readings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sensor_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('time');
            $table->decimal('temperature', 5, 2)->nullable();
            $table->decimal('humidity', 5, 2)->nullable();

            $table->index(['sensor_id', 'time']);
            $table->index('time');
        });

        Schema::table('alerts', function (Blueprint $table) {
            $table->foreignId('sensor_id')->nullable()->after('dedupe_key')->constrained()->nullOnDelete();
        });
    }
};
