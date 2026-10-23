<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('carer')->after('email');
        });

        // Accounts created before roles existed were all seeded admins.
        DB::table('users')->update(['role' => 'admin']);

        Schema::table('rooms', function (Blueprint $table) {
            $table->string('kind')->default('other')->after('name');
            // Floor plan placement on a 12 x 8 grid; null means "auto-place".
            $table->unsignedTinyInteger('plan_x')->nullable();
            $table->unsignedTinyInteger('plan_y')->nullable();
            $table->unsignedTinyInteger('plan_w')->nullable();
            $table->unsignedTinyInteger('plan_h')->nullable();
        });

        Schema::create('settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->json('value')->nullable();
            $table->timestamps();
        });

        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->string('rule');
            $table->string('severity');
            $table->string('dedupe_key');
            $table->foreignId('sensor_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('room_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->timestampTz('triggered_at');
            $table->timestampTz('acknowledged_at')->nullable();
            $table->foreignId('acknowledged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('resolved_at')->nullable();
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('notified_at')->nullable();
            $table->timestamps();

            $table->index(['dedupe_key', 'resolved_at']);
            $table->index('triggered_at');
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action');
            $table->string('description');
            $table->json('properties')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestampTz('created_at');

            $table->index('created_at');
            $table->index('action');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('settings');

        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn(['kind', 'plan_x', 'plan_y', 'plan_w', 'plan_h']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }
};
