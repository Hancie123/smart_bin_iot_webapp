<?php

namespace App\Support;

use App\Models\Alert;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * One local day at a glance: activity against the usual, the night before, comfort, and alerts.
 * Shared by the Daily summary page, the morning email and the Telegram digest.
 */
class DailySummary
{
    public function __construct(protected CareInsights $insights) {}

    /**
     * @return array<string, mixed>
     */
    public function for(CarbonImmutable $date): array
    {
        $tz = Settings::timezone();
        $start = $date->setTimezone($tz)->startOfDay();
        $end = $start->addDay();
        $now = CarbonImmutable::now();
        $until = $end->lt($now) ? $end : $now;

        $events = $this->insights->activationEvents($start->utc(), $until->utc());
        $byHour = $events->countBy(fn ($e) => $e->time->hour);
        $byLocation = $events->countBy('location')->sortDesc();

        // The typical full day, from the baseline days before this one.
        $baselineStart = $start->subDays(CareInsights::BASELINE_DAYS);
        $history = $this->insights->activationEvents($baselineStart->utc(), $start->utc());
        $baselineDays = $history->map(fn ($e) => $e->time->toDateString())->unique()->count();
        $typicalTotal = $baselineDays ? round($history->count() / $baselineDays) : null;

        // The night that ended on the morning of this day.
        $nights = $this->insights->nights(1, $start->setHour((int) Settings::get('night_end'))->addHours(4));

        $environment = DB::selectOne(<<<'SQL'
            SELECT min(temperature) AS min_t, avg(temperature) AS avg_t, max(temperature) AS max_t, avg(humidity) AS avg_h,
                   count(*) FILTER (WHERE temperature < ?) AS cold_readings, count(*) AS readings
            FROM environment_readings
            WHERE time >= ? AND time < ?
            SQL, [Settings::get('cold_threshold'), $start->utc(), $until->utc()]);

        $alerts = Alert::whereBetween('triggered_at', [$start->utc(), $until->utc()])
            ->orderByDesc('triggered_at')
            ->get(['id', 'severity', 'title', 'message', 'triggered_at', 'resolved_at']);

        $peakHour = $byHour->isEmpty() ? null : $byHour->sortDesc()->keys()->first();
        $first = $events->first(fn ($e) => ! Settings::isNightHour($e->time->hour))?->time;
        $last = $events->last(fn ($e) => ! Settings::isNightHour($e->time->hour))?->time;

        return [
            'date' => $start->toDateString(),
            'label' => $start->format('l j F Y'),
            'complete' => $end->lte($now),
            'activity' => [
                'total' => $events->count(),
                'typical' => $typicalTotal,
                'baselineDays' => $baselineDays,
                'peakHour' => $peakHour,
                'firstActive' => $first?->format('H:i'),
                'lastActive' => $last?->format('H:i'),
                'byLocation' => $byLocation->map(fn ($count, $location) => ['location' => $location, 'count' => $count])->values()->all(),
            ],
            'night' => $nights[0],
            'environment' => [
                'min' => $environment->min_t === null ? null : round((float) $environment->min_t, 1),
                'avg' => $environment->avg_t === null ? null : round((float) $environment->avg_t, 1),
                'max' => $environment->max_t === null ? null : round((float) $environment->max_t, 1),
                'humidity' => $environment->avg_h === null ? null : round((float) $environment->avg_h),
                'coldMinutesShare' => $environment->readings ? round($environment->cold_readings / $environment->readings * 100) : null,
            ],
            'alerts' => $alerts->map(fn (Alert $a) => [
                'id' => $a->id,
                'severity' => $a->severity,
                'title' => $a->title,
                'message' => $a->message,
                'triggeredAt' => $a->triggered_at->toIso8601ZuluString(),
                'resolved' => $a->resolved_at !== null,
            ])->all(),
        ];
    }
}
