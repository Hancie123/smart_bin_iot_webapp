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
        Schema::create('bins', function (Blueprint $table) {
            $table->id();
            // The id the device publishes under: smart_bin/bin/<code>.
            $table->string('code')->unique();
            $table->string('name');
            $table->string('address')->nullable();
            // Distance from the ultrasonic sensor to the bottom of the empty bin.
            $table->unsignedSmallInteger('depth_cm')->default(100);

            // Latest values, so the bin list never has to scan the readings table.
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('distance_cm', 6, 1)->nullable();
            $table->unsignedTinyInteger('fill_percent')->nullable();
            $table->decimal('temperature', 5, 2)->nullable();
            $table->decimal('gas_ppm', 7, 1)->nullable();
            $table->timestampTz('last_seen_at')->nullable();
            $table->timestamps();
        });

        Schema::create('bin_readings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bin_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('time');
            $table->decimal('distance_cm', 6, 1)->nullable();
            $table->unsignedTinyInteger('fill_percent')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('temperature', 5, 2)->nullable();
            $table->decimal('gas_ppm', 7, 1)->nullable();

            $table->index(['bin_id', 'time']);
            $table->index('time');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('bin_readings');
        Schema::dropIfExists('bins');
    }
};
