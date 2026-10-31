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
        // A truck stopped at a bin during a shift, detected from its GPS track.
        Schema::create('bin_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shift_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bin_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('arrived_at');
            $table->unsignedSmallInteger('distance_m');
            $table->timestamps();

            $table->unique(['shift_id', 'bin_id']);
        });

        // Whether the truck was really at the bin when the driver tapped "Emptied".
        Schema::table('bin_collections', function (Blueprint $table) {
            $table->boolean('verified')->nullable()->after('source');
        });

        // A driver's report of a damaged or overflowing bin, with a photo.
        Schema::create('bin_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bin_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind');
            $table->text('note')->nullable();
            $table->string('photo_path')->nullable();
            $table->timestampTz('resolved_at')->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['bin_id', 'resolved_at']);
        });

        // Expo push tokens of the phones a driver is signed in on.
        Schema::create('push_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('token')->unique();
            $table->string('platform', 20)->nullable();
            $table->timestamps();
        });

        // The round as planned when the shift started, to compare with what was driven.
        Schema::table('shifts', function (Blueprint $table) {
            $table->json('planned_route')->nullable()->after('distance_metres');
            $table->unsignedInteger('planned_metres')->nullable()->after('planned_route');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->dropColumn(['planned_route', 'planned_metres']);
        });

        Schema::dropIfExists('push_tokens');
        Schema::dropIfExists('bin_reports');

        Schema::table('bin_collections', function (Blueprint $table) {
            $table->dropColumn('verified');
        });

        Schema::dropIfExists('bin_visits');
    }
};
