<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Notifications\AlertRaisedNotification;
use App\Support\Audit;
use App\Support\DriverPush;
use App\Support\Settings;
use DateTimeZone;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class SettingsController extends Controller
{
    public function edit(): Response
    {
        $settings = Settings::all();

        return Inertia::render('Settings', [
            'values' => [
                ...$settings,
                // The token itself never goes to the browser; only whether one is saved.
                'telegram_bot_token' => null,
                'telegram_configured' => filled($settings['telegram_bot_token']),
            ],
            'timezones' => DateTimeZone::listIdentifiers(),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'timezone' => ['required', Rule::in(DateTimeZone::listIdentifiers())],
            'listener_offline_minutes' => ['required', 'integer', 'between:1,60'],
            'bin_nearly_full_percent' => ['required', 'integer', 'between:10,99', 'lt:bin_full_percent'],
            'bin_full_percent' => ['required', 'integer', 'between:20,100'],
            'odour_moderate_ppm' => ['required', 'numeric', 'between:10,10000', 'lt:odour_strong_ppm'],
            'odour_strong_ppm' => ['required', 'numeric', 'between:20,10000'],
            'odour_hot_temperature' => ['required', 'numeric', 'between:10,60'],
            'bin_offline_minutes' => ['required', 'integer', 'between:5,1440'],
            'organic_odour_moderate_ppm' => ['required', 'numeric', 'between:10,10000', 'lt:organic_odour_strong_ppm'],
            'organic_odour_strong_ppm' => ['required', 'numeric', 'between:20,10000'],
            'odour_stale_hours' => ['required', 'integer', 'between:1,336'],
            'fire_temperature' => ['required', 'numeric', 'between:30,150'],
            'fire_temperature_rise' => ['required', 'numeric', 'between:2,100'],
            'battery_low_percent' => ['required', 'integer', 'between:1,90'],
            'bin_moved_metres' => ['required', 'integer', 'between:10,100000'],
            'forecast_alert_hours' => ['required', 'integer', 'between:1,168'],
            'route_fill_threshold' => ['required', 'integer', 'between:0,100'],
            'depot_name' => ['nullable', 'string', 'max:100'],
            'depot_latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:depot_longitude'],
            'depot_longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:depot_latitude'],
            'dispatch_phone' => ['nullable', 'string', 'max:30', 'regex:/^\+?[0-9 ()\-]{3,30}$/'],
            'notify_min_severity' => ['required', Rule::in(Alert::SEVERITIES)],
            'notify_emails' => ['array'],
            'notify_emails.*' => ['email'],
            'telegram_bot_token' => ['nullable', 'string', 'max:100'],
            'telegram_clear' => ['boolean'],
            'telegram_chat_id' => ['nullable', 'string', 'max:50'],
            'daily_report_enabled' => ['boolean'],
            'daily_report_time' => ['required', 'date_format:H:i'],
            'daily_report_emails' => ['array'],
            'daily_report_emails.*' => ['email'],
            'retention_days' => ['required', 'integer', 'min:0', 'max:3650'],
        ]);

        // A blank token field keeps the saved token unless "remove" was ticked.
        if ($request->boolean('telegram_clear')) {
            $data['telegram_bot_token'] = null;
        } elseif (blank($data['telegram_bot_token'] ?? null)) {
            unset($data['telegram_bot_token']);
        }
        unset($data['telegram_clear']);

        $changed = DB::transaction(function () use ($data) {
            $before = Settings::all();
            Settings::set($data);

            $changed = array_keys(array_filter($data, fn ($value, $key) => $before[$key] != $value, ARRAY_FILTER_USE_BOTH));
            Audit::log('settings.updated', 'Updated settings', ['changed' => $changed]);

            return $changed;
        });

        // Which bins are due, and where rounds start, changed for every driver.
        if (array_intersect($changed, ['route_fill_threshold', 'depot_latitude', 'depot_longitude'])) {
            DriverPush::roundChanged(null, 'Collection settings changed. Refresh your route.');
        }

        return back()->with('success', 'Settings saved.');
    }

    /**
     * Send a sample alert through every configured channel.
     */
    public function test(): RedirectResponse
    {
        $alert = new Alert([
            'rule' => 'test',
            'severity' => Alert::SEVERITY_INFO,
            'title' => 'Test notification',
            'message' => 'Notifications from Smart Bin are working.',
            'triggered_at' => now(),
        ]);

        try {
            $sent = AlertRaisedNotification::send($alert);
        } catch (Throwable $e) {
            return back()->withErrors(['notifications' => 'Sending failed: '.$e->getMessage()]);
        }

        if (! $sent) {
            return back()->withErrors(['notifications' => 'Add an email address or a Telegram bot first.']);
        }

        Audit::log('settings.test_notification', 'Sent a test notification');

        return back()->with('success', 'Test notification sent.');
    }
}
