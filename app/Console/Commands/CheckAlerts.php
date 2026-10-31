<?php

namespace App\Console\Commands;

use App\Support\AlertEngine;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('smart_bin:check-alerts')]
#[Description('Evaluate the Smart Bin alert rules and raise, update or resolve alerts')]
class CheckAlerts extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(AlertEngine $engine): int
    {
        $counts = $engine->run();

        $this->info("Alerts raised: {$counts['raised']}, updated: {$counts['updated']}, resolved: {$counts['resolved']}");

        return self::SUCCESS;
    }
}
