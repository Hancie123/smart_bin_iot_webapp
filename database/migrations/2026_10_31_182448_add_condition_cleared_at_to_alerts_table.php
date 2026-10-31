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
        Schema::table('alerts', function (Blueprint $table) {
            // When the condition behind the alert actually ended. An alert resolved by hand while
            // its condition still holds keeps this empty, so the same condition is not raised again.
            $table->timestampTz('condition_cleared_at')->nullable()->after('resolved_by');
        });

        // Alerts resolved before this change count as cleared, so none of them stays snoozed.
        DB::table('alerts')->whereNotNull('resolved_at')->update(['condition_cleared_at' => DB::raw('resolved_at')]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('alerts', function (Blueprint $table) {
            $table->dropColumn('condition_cleared_at');
        });
    }
};
