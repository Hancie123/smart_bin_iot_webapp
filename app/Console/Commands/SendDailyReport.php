<?php

namespace App\Console\Commands;

use App\Notifications\Channels\TelegramChannel;
use App\Notifications\DailySummaryNotification;
use App\Support\DailySummary;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

#[Signature('smart_bin:daily-report {--date= : Day to report on (Y-m-d), default yesterday} {--force : Send even if disabled or already sent}')]
#[Description('Send the Smart Bin daily summary by email and Telegram')]
class SendDailyReport extends Command
{
    /**
     * Runs every 15 minutes from the scheduler; sends once per day after the configured time.
     */
    public function handle(DailySummary $summaries): int
    {
        $tz = Settings::timezone();
        $now = CarbonImmutable::now($tz);
        $force = $this->option('force');

        if (! $force) {
            [$hour, $minute] = array_map('intval', explode(':', Settings::get('daily_report_time')));

            if (! Settings::get('daily_report_enabled') || $now->lt($now->setTime($hour, $minute))) {
                return self::SUCCESS;
            }

            if (Cache::has($this->sentKey($now))) {
                return self::SUCCESS;
            }
        }

        $routes = [];
        if ($emails = array_filter((array) Settings::get('daily_report_emails'))) {
            $routes['mail'] = $emails;
        }
        if (filled(Settings::get('telegram_chat_id')) && filled(Settings::get('telegram_bot_token'))) {
            $routes[TelegramChannel::class] = Settings::get('telegram_chat_id');
        }

        if ($routes === []) {
            $this->warn('No daily report recipients are configured.');

            return self::SUCCESS;
        }

        $date = $this->option('date') ? CarbonImmutable::parse($this->option('date'), $tz) : $now->subDay();
        Notification::routes($routes)->notifyNow(new DailySummaryNotification($summaries->for($date)));
        Cache::put($this->sentKey($now), true, now()->addDays(2));

        $this->info('Daily summary for '.$date->toDateString().' sent.');

        return self::SUCCESS;
    }

    protected function sentKey(CarbonImmutable $now): string
    {
        return 'smart_bin.daily-report.sent.'.$now->toDateString();
    }
}
