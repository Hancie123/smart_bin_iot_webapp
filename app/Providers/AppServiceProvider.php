<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\DevCommands;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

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

        // Per account from one address, per account overall so guessing from many addresses is
        // slowed down too, and per address so one machine cannot sweep through accounts.
        RateLimiter::for('login', function (Request $request) {
            $email = Str::lower((string) $request->input('email'));

            return [
                Limit::perMinute(20)->by('ip:'.$request->ip()),
                Limit::perMinute(5)->by("email-ip:{$email}|{$request->ip()}"),
                Limit::perHour(20)->by("email:{$email}"),
            ];
        });

        // The driver app uploads positions every few seconds while driving, plus round refreshes.
        RateLimiter::for('driver-api', fn (Request $request) => Limit::perMinute(120)->by('driver:'.$request->user()?->id));

        // A device registers once; a handful an hour per address is plenty, and keeps a leaked key from filling the list.
        RateLimiter::for('device-register', fn (Request $request) => Limit::perHour(10)->by('device-register:'.$request->ip()));

        // Smart bins posting over HTTPS, per device token, so one chatty or stolen device cannot drown out the rest.
        RateLimiter::for('device-api', fn (Request $request) => Limit::perMinute(30)->by('device:'.hash('sha256', (string) $request->bearerToken())));
    }
}
