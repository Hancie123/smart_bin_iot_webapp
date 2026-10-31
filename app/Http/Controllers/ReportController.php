<?php

namespace App\Http\Controllers;

use App\Support\Audit;
use App\Support\DailySummary;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Artisan;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function daily(DailySummary $summaries, ?string $date = null): Response
    {
        $tz = Settings::timezone();
        $today = CarbonImmutable::now($tz)->startOfDay();
        $day = rescue(fn () => CarbonImmutable::createFromFormat('Y-m-d', (string) $date, $tz)->startOfDay(), null, false) ?? $today->subDay();

        if ($day->gt($today)) {
            $day = $today;
        }

        return Inertia::render('Reports/Daily', [
            'summary' => $summaries->for($day),
            'previousDate' => $day->subDay()->toDateString(),
            'nextDate' => $day->lt($today) ? $day->addDay()->toDateString() : null,
            'reportEnabled' => (bool) Settings::get('daily_report_enabled'),
            'reportTime' => Settings::get('daily_report_time'),
        ]);
    }

    public function send(string $date): RedirectResponse
    {
        $exit = Artisan::call('smart_bin:daily-report', ['--date' => $date, '--force' => true]);
        $output = trim(Artisan::output());

        if ($exit !== 0 || str_contains($output, 'No daily report recipients')) {
            return back()->withErrors(['report' => $output ?: 'Sending failed.']);
        }

        Audit::log('report.sent', "Sent the daily summary for {$date}", ['date' => $date]);

        return back()->with('success', 'Daily summary sent.');
    }
}
