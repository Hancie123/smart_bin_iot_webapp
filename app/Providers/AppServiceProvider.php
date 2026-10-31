<?php

namespace App\Providers;

use Illuminate\Foundation\DevCommands;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // `composer run dev` also runs the alert scheduler and the MQTT collector
        // (Reverb registers its own `reverb:start`).
        DevCommands::artisan('schedule:work', 'scheduler');
        DevCommands::artisan('smart_bin:mqtt-listen', 'mqtt');
    }
}
