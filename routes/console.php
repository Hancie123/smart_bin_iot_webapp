<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Run with `php artisan schedule:work` (development) or a cron entry for `schedule:run` (production).
Schedule::command('smart_bin:check-alerts')->everyMinute()->withoutOverlapping();
Schedule::command('smart_bin:daily-report')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('smart_bin:prune')->dailyAt('03:30');
