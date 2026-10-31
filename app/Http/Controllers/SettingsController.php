<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Notifications\AlertRaisedNotification;
use App\Support\Audit;
use App\Support\Settings;
use DateTimeZone;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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
            'night_start' => ['required', 'integer', 'between:0,23'],
            'night_end' => ['required', 'integer', 'between:0,23', 'different:night_start'],
            'cold_threshold' => ['required', 'numeric', 'between:5,30'],
            'cold_minutes' => ['required', 'integer', 'between:5,240'],
            'inactivity_hours' => ['required', 'integer', 'between:1,24'],
            'night_motion_alerts' => ['boolean'],
            'low_activity_percent' => ['required', 'integer', 'between:10,90'],
            'low_battery' => ['required', 'integer', 'between:5,50'],
            'offline_motion_minutes' => ['required', 'integer', 'between:10,1440'],
            'offline_environment_minutes' => ['required', 'integer', 'between:2,240'],
            'listener_offline_minutes' => ['required', 'integer', 'between:1,60'],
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

        $before = Settings::all();
        Settings::set($data);

        $changed = array_keys(array_filter($data, fn ($value, $key) => $before[$key] != $value, ARRAY_FILTER_USE_BOTH));
        Audit::log('settings.updated', 'Updated settings', ['changed' => $changed]);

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
