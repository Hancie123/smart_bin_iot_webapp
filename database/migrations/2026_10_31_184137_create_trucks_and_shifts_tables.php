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
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone', 30)->nullable()->after('email');
        });

        // Collection trucks. Each is assigned to at most one driver, who starts shifts in it.
        Schema::create('trucks', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('plate')->unique();
            $table->foreignId('driver_id')->nullable()->unique()->constrained('users')->nullOnDelete();
            $table->boolean('active')->default(true);

            // Latest position from the driver's phone, so the fleet map never scans the track.
            $table->decimal('last_latitude', 10, 7)->nullable();
            $table->decimal('last_longitude', 10, 7)->nullable();
            $table->decimal('last_speed_kmh', 5, 1)->nullable();
            $table->unsignedSmallInteger('last_heading')->nullable();
            $table->timestampTz('last_position_at')->nullable();
            $table->timestamps();
        });

        // One driver in one truck from "start shift" to "end shift".
        Schema::create('shifts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('truck_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('started_at');
            $table->timestampTz('ended_at')->nullable();
            $table->unsignedInteger('distance_metres')->default(0);
            $table->timestamps();

            $table->index(['user_id', 'ended_at']);
            $table->index(['truck_id', 'ended_at']);
        });

        // The GPS track of each shift, as sent by the driver app.
        Schema::create('truck_positions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shift_id')->constrained()->cascadeOnDelete();
            $table->foreignId('truck_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('time');
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->decimal('speed_kmh', 5, 1)->nullable();
            $table->unsignedSmallInteger('heading')->nullable();
            $table->unsignedSmallInteger('accuracy_m')->nullable();

            $table->index(['shift_id', 'time']);
            $table->index('time');
        });

        // Which shift (and so which truck) emptied the bin.
        Schema::table('bin_collections', function (Blueprint $table) {
            $table->foreignId('shift_id')->nullable()->after('user_id')->constrained()->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('bin_collections', function (Blueprint $table) {
            $table->dropConstrainedForeignId('shift_id');
        });

        Schema::dropIfExists('truck_positions');
        Schema::dropIfExists('shifts');
        Schema::dropIfExists('trucks');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('phone');
        });
    }
};
