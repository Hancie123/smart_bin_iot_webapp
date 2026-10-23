<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Run with `php artisan schedule:work` (development) or a cron entry for `schedule:run` (production).
Schedule::command('carelink:check-alerts')->everyMinute()->withoutOverlapping();
Schedule::command('carelink:daily-report')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('carelink:prune')->dailyAt('03:30');
