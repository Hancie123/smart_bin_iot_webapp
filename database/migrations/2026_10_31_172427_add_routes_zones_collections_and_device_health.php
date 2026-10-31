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
        // Areas bins are grouped into, each with its own team to alert.
        Schema::create('zones', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->json('notify_emails')->nullable();
            $table->string('telegram_chat_id')->nullable();
            $table->timestamps();
        });

        Schema::table('bins', function (Blueprint $table) {
            $table->foreignId('zone_id')->nullable()->after('id')->constrained()->nullOnDelete();
            // general, recycling, organic or glass: decides odour thresholds and which round collects it.
            $table->string('waste_type')->default('general')->after('name');
            // Kept here so odour and fill prediction never have to search the collection log.
            $table->timestampTz('last_emptied_at')->nullable()->after('last_seen_at');

            // Device health from the latest message.
            $table->unsignedTinyInteger('battery')->nullable()->after('gas_ppm');
            $table->smallInteger('rssi')->nullable()->after('battery');
            $table->boolean('tilted')->default(false)->after('rssi');

            // Where the bin belongs; a GPS fix too far from here means it was moved or stolen.
            $table->decimal('home_latitude', 10, 7)->nullable()->after('longitude');
            $table->decimal('home_longitude', 10, 7)->nullable()->after('home_latitude');
        });

        DB::table('bins')->whereNotNull('latitude')->update([
            'home_latitude' => DB::raw('latitude'),
            'home_longitude' => DB::raw('longitude'),
        ]);

        Schema::table('bin_readings', function (Blueprint $table) {
            $table->unsignedTinyInteger('battery')->nullable();
            $table->smallInteger('rssi')->nullable();
            $table->boolean('tilted')->nullable();
        });

        // Every time a bin is emptied: detected from a fill drop, marked by a driver, or both.
        Schema::create('bin_collections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bin_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestampTz('collected_at');
            $table->unsignedTinyInteger('fill_before')->nullable();
            $table->string('source');
            $table->timestamps();

            $table->index(['bin_id', 'collected_at']);
            $table->index(['user_id', 'collected_at']);
            $table->index('collected_at');
        });

        // Drivers replace carers; a driver's zone decides which bins are theirs.
        DB::table('users')->where('role', 'carer')->update(['role' => 'driver']);

        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('driver')->change();
            $table->foreignId('zone_id')->nullable()->after('role')->constrained()->nullOnDelete();
        });

        Schema::table('alerts', function (Blueprint $table) {
            $table->foreignId('bin_id')->nullable()->after('dedupe_key')->constrained()->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('bin_id');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('zone_id');
            $table->string('role')->default('carer')->change();
        });

        DB::table('users')->where('role', 'driver')->update(['role' => 'carer']);

        Schema::dropIfExists('bin_collections');

        Schema::table('bin_readings', function (Blueprint $table) {
            $table->dropColumn(['battery', 'rssi', 'tilted']);
        });

        Schema::table('bins', function (Blueprint $table) {
            $table->dropConstrainedForeignId('zone_id');
            $table->dropColumn(['waste_type', 'last_emptied_at', 'battery', 'rssi', 'tilted', 'home_latitude', 'home_longitude']);
        });

        Schema::dropIfExists('zones');
    }
};
