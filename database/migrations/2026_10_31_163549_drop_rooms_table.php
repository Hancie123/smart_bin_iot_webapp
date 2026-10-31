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
            $table->dropConstrainedForeignId('room_id');
        });

        Schema::table('sensors', function (Blueprint $table) {
            $table->dropConstrainedForeignId('room_id');
        });

        Schema::dropIfExists('rooms');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('kind')->default('other');
            $table->unsignedTinyInteger('plan_x')->nullable();
            $table->unsignedTinyInteger('plan_y')->nullable();
            $table->unsignedTinyInteger('plan_w')->nullable();
            $table->unsignedTinyInteger('plan_h')->nullable();
            $table->timestamps();
        });

        Schema::table('sensors', function (Blueprint $table) {
            $table->foreignId('room_id')->nullable()->after('type')->constrained()->nullOnDelete();
        });

        Schema::table('alerts', function (Blueprint $table) {
            $table->foreignId('room_id')->nullable()->after('sensor_id')->constrained()->nullOnDelete();
        });
    }
};
