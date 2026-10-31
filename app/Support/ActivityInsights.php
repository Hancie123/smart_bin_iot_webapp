<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Higher-level analytics built on motion activations: activity baselines. All day/hour boundaries use the configured local timezone.
 */
class ActivityInsights
{
    /** Days of history that make up the "typical day" baseline. */
    public const BASELINE_DAYS = 14;

    protected string $tz;

    public function __construct()
    {
        $this->tz = Settings::timezone();
    }

    /**
     * Activation moments (a sensor switching to occupied) between two instants, in local time.
     *
     * @return Collection<int, object{time: CarbonImmutable, location: string}|null, kind: string}>
     */
    public function activationEvents(CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        $rows = DB::select(<<<'SQL'
            SELECT time, location
            FROM (
                SELECT m.time,
                       m.occupancy,
                       lag(m.occupancy) OVER (PARTITION BY m.sensor_id ORDER BY m.time) AS previous,
                       s.device_id AS location
                FROM motion_events m
                JOIN sensors s ON s.id = m.sensor_id
                WHERE m.time >= ?::timestamptz - interval '1 day' AND m.time < ?
            ) events
            WHERE occupancy AND previous IS NOT TRUE AND time >= ?
            ORDER BY time
            SQL, [$from, $to, $from]);

        return collect($rows)->map(function ($row) {
            $row->time = CarbonImmutable::parse($row->time)->setTimezone($this->tz);

            return $row;
        });
    }

    public function activationCount(CarbonImmutable $from, CarbonImmutable $to): int
    {
        return $this->activationEvents($from, $to)->count();
    }

    /**
     * Today's activations per local hour against the typical day from the previous two weeks.
     * Only days that recorded any motion count toward the baseline, so the period before the
     * sensors were installed doesn't drag the average down.
     *
     * @return array{hours: list<array{hour: int, today: int, typical: float}>, baselineDays: int, todaySoFar: int, typicalSoFar: float, currentHour: int}
     */
    public function routineComparison(?CarbonImmutable $now = null): array
    {
        $now = ($now ?? CarbonImmutable::now())->setTimezone($this->tz);
        $todayStart = $now->startOfDay();
        $baselineStart = $todayStart->subDays(self::BASELINE_DAYS);

        $events = $this->activationEvents($baselineStart->utc(), $now->utc());
        [$today, $history] = $events->partition(fn ($e) => $e->time->gte($todayStart));

        $baselineDays = $history->map(fn ($e) => $e->time->toDateString())->unique()->count();
        $todayByHour = $today->countBy(fn ($e) => $e->time->hour);
        $historyByHour = $history->countBy(fn ($e) => $e->time->hour);

        $hours = [];
        $todaySoFar = 0;
        $typicalSoFar = 0.0;

        for ($hour = 0; $hour < 24; $hour++) {
            $typical = $baselineDays ? round(($historyByHour[$hour] ?? 0) / $baselineDays, 1) : 0.0;
            $hours[] = ['hour' => $hour, 'today' => (int) ($todayByHour[$hour] ?? 0), 'typical' => $typical];

            if ($hour <= $now->hour) {
                $todaySoFar += (int) ($todayByHour[$hour] ?? 0);
                // Only the elapsed fraction of the current hour is "expected" so far.
                $typicalSoFar += $hour < $now->hour ? $typical : $typical * ($now->minute / 60);
            }
        }

        return [
            'hours' => $hours,
            'baselineDays' => $baselineDays,
            'todaySoFar' => $todaySoFar,
            'typicalSoFar' => round($typicalSoFar, 1),
            'currentHour' => $now->hour,
        ];
    }
}
