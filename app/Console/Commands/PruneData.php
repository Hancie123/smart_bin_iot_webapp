<?php

namespace App\Console\Commands;

use App\Support\Settings;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

#[Signature('smart_bin:prune {--days= : Override the retention period from settings}')]
#[Description('Delete sensor data, resolved alerts and audit entries older than the retention period')]
class PruneData extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $days = (int) ($this->option('days') ?? Settings::get('retention_days'));

        if ($days <= 0) {
            $this->info('Retention is set to keep data forever; nothing pruned.');

            return self::SUCCESS;
        }

        $cutoff = now()->subDays($days);

        $counts = [
            'bin readings' => DB::table('bin_readings')->where('time', '<', $cutoff)->delete(),
            'truck positions' => DB::table('truck_positions')->where('time', '<', $cutoff)->delete(),
            // A snoozed alert (resolved by hand, condition still true) is kept so it stays quiet.
            'resolved alerts' => DB::table('alerts')->whereNotNull('resolved_at')->whereNotNull('condition_cleared_at')->where('triggered_at', '<', $cutoff)->delete(),
            'audit entries' => DB::table('audit_logs')->where('created_at', '<', $cutoff)->delete(),
        ];

        foreach ($counts as $what => $count) {
            $this->line("Deleted {$count} {$what} older than {$days} days.");
        }

        return self::SUCCESS;
    }
}
