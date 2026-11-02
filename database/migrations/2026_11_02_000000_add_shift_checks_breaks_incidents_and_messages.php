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
        // The pre-shift vehicle check, and the fuel and odometer log made when the shift ends.
        Schema::table('shifts', function (Blueprint $table) {
            $table->json('checklist')->nullable()->after('planned_metres');
            $table->decimal('odometer_start_km', 9, 1)->nullable()->after('checklist');
            $table->decimal('odometer_km', 9, 1)->nullable()->after('odometer_start_km');
            $table->string('fuel_level', 20)->nullable()->after('odometer_km');
            $table->decimal('fuel_litres', 6, 1)->nullable()->after('fuel_level');
            $table->text('end_note')->nullable()->after('fuel_litres');
        });

        // The truck's last odometer reading, so the next one can be checked against it.
        Schema::table('trucks', function (Blueprint $table) {
            $table->decimal('odometer_km', 9, 1)->nullable()->after('active');
        });

        // A break during a shift: location sharing is paused but the shift stays open.
        Schema::create('shift_breaks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shift_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('started_at');
            $table->timestampTz('ended_at')->nullable();
            $table->timestamps();

            $table->index(['shift_id', 'ended_at']);
        });

        // An SOS or an incident on the road, with where the truck was.
        Schema::create('incidents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('truck_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 30);
            $table->text('note')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->unsignedInteger('accuracy_m')->nullable();
            $table->timestampTz('recorded_at')->nullable();
            $table->timestampTz('resolved_at')->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('resolved_at');
        });

        // Each driver's conversation with dispatch.
        Schema::create('driver_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('driver_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('from', 10);
            $table->text('body');
            $table->timestampTz('read_at')->nullable();
            $table->timestamps();

            $table->index(['driver_id', 'id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('driver_messages');
        Schema::dropIfExists('incidents');
        Schema::dropIfExists('shift_breaks');

        Schema::table('trucks', function (Blueprint $table) {
            $table->dropColumn('odometer_km');
        });

        Schema::table('shifts', function (Blueprint $table) {
            $table->dropColumn(['checklist', 'odometer_start_km', 'odometer_km', 'fuel_level', 'fuel_litres', 'end_note']);
        });
    }
};
