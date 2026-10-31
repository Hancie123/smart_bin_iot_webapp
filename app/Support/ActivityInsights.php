<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Higher-level analytics built on motion activations: activity baselines and movement between
 * locations. All day/hour boundaries use the configured local timezone.
 */
class ActivityInsights
{
    /** A move between rooms only counts if the next room activates within this time. */
    protected const TRANSITION_WINDOW_MINUTES = 30;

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
     * @return Collection<int, object{time: CarbonImmutable, location: string, room_id: int|null, kind: string}>
     */
    public function activationEvents(CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        $rows = DB::select(<<<'SQL'
            SELECT time, location, room_id, kind
            FROM (
                SELECT m.time,
                       m.occupancy,
                       lag(m.occupancy) OVER (PARTITION BY m.sensor_id ORDER BY m.time) AS previous,
                       coalesce(r.name, s.device_id) AS location,
                       r.id AS room_id,
                       coalesce(r.kind, 'other') AS kind
                FROM motion_events m
                JOIN sensors s ON s.id = m.sensor_id
                LEFT JOIN rooms r ON r.id = s.room_id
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

    /**
     * Counted moves between rooms: one room activating, then a different room within 30 minutes.
     *
     * @return list<array{from: string, to: string, count: int}>
     */
    public function transitions(CarbonImmutable $from, CarbonImmutable $to, int $limit = 12): array
    {
        $counts = [];
        $previous = null;

        foreach ($this->activationEvents($from, $to) as $event) {
            if (
                $previous
                && $previous->location !== $event->location
                && $previous->time->diffInMinutes($event->time) <= self::TRANSITION_WINDOW_MINUTES
            ) {
                $key = $previous->location."\0".$event->location;
                $counts[$key] = ($counts[$key] ?? 0) + 1;
            }

            $previous = $event;
        }

        arsort($counts);

        return collect($counts)
            ->take($limit)
            ->map(function ($count, $key) {
                [$from, $to] = explode("\0", $key);

                return ['from' => $from, 'to' => $to, 'count' => $count];
            })
            ->values()
            ->all();
    }
}
