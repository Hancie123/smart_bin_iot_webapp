<?php

namespace App\Console\Commands;

use App\Models\Bin;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('smart_bin:device-token {code : The bin code, as on the Bins page}')]
#[Description('Issue a new HTTPS token for a smart bin device, replacing its old one')]
class DeviceToken extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $bin = Bin::firstWhere('code', $this->argument('code'));

        if ($bin === null) {
            $this->error("No bin has the code {$this->argument('code')}. Add it on the Bins page first.");

            return self::FAILURE;
        }

        $token = ($bin->device ?? $bin->device()->create())->issueToken();

        $this->info("New token for {$bin->code}. Copy it into the firmware now; it is not shown again:");
        $this->line($token);
        $this->newLine();
        $this->line('POST '.route('api.v1.device.readings').' with Authorization: Bearer <token> and a JSON reading.');

        return self::SUCCESS;
    }
}
