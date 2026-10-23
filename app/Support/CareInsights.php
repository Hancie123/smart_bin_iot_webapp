<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Higher-level care analytics built on motion activations: routine baselines, movement between
 * rooms, and night-time rest. All day/hour boundaries use the configured local timezone.
 */
class CareInsights
{
    /** Activations closer together than this belong to one "cluster" of activity. */
    protected const CLUSTER_GAP_MINUTES = 15;

    /** Quiet needed before a cluster for it to count as getting up. */
    protected const GET_UP_QUIET_MINUTES = 45;

    /** Bathroom activations closer together than this are one visit. */
    protected const BATHROOM_VISIT_GAP_MINUTES = 10;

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

    /**
     * Rest estimates for the most recent nights, newest first. A night is labelled by the date
     * it starts on and spans the configured night window.
     *
     * @return list<array<string, mixed>>
     */
    public function nights(int $count, ?CarbonImmutable $now = null): array
    {
        $now = ($now ?? CarbonImmutable::now())->setTimezone($this->tz);
        $startHour = (int) Settings::get('night_start');
        $endHour = (int) Settings::get('night_end');
        $length = (($endHour - $startHour + 24) % 24) ?: 24;

        // The newest night is the latest one that has already started.
        $latestStart = $now->startOfDay()->setHour($startHour);
        if ($latestStart->gt($now)) {
            $latestStart = $latestStart->subDay();
        }

        $earliestStart = $latestStart->subDays($count - 1);
        $events = $this->activationEvents($earliestStart->subHours(2)->utc(), $latestStart->addHours($length + 3)->utc());

        $nights = [];
        for ($i = 0; $i < $count; $i++) {
            $start = $latestStart->subDays($i);
            $nights[] = $this->analyseNight($start, $start->addHours($length), $events, $now);
        }

        return $nights;
    }

    /**
     * @param  Collection<int, object>  $events
     * @return array<string, mixed>
     */
    protected function analyseNight(CarbonImmutable $start, CarbonImmutable $end, Collection $events, CarbonImmutable $now): array
    {
        $context = $events->filter(fn ($e) => $e->time->gte($start->subHours(2)) && $e->time->lt($end->addHours(3)))->values();
        $inside = $context->filter(fn ($e) => $e->time->gte($start) && $e->time->lt($end))->values();

        // Longest quiet gap between consecutive activations whose midpoint falls inside the night.
        $rest = null;
        for ($i = 1; $i < $context->count(); $i++) {
            $from = $context[$i - 1]->time;
            $to = $context[$i]->time;
            $mid = $from->addSeconds((int) ($from->diffInSeconds($to) / 2));

            if ($mid->gte($start) && $mid->lt($end) && (! $rest || $from->diffInMinutes($to) > $rest['minutes'])) {
                $rest = ['from' => $from, 'to' => $to, 'minutes' => (int) $from->diffInMinutes($to)];
            }
        }

        // Get-ups: clusters inside the night that follow known activity and a long quiet spell.
        $getUps = 0;
        $lastActivity = $context->filter(fn ($e) => $e->time->lt($start))->last()?->time;
        $clusterEnd = null;
        foreach ($inside as $event) {
            $startsCluster = ! $clusterEnd || $clusterEnd->diffInMinutes($event->time) >= self::CLUSTER_GAP_MINUTES;
            $previous = $clusterEnd ?? $lastActivity;

            if ($startsCluster && $previous && $previous->diffInMinutes($event->time) >= self::GET_UP_QUIET_MINUTES) {
                $getUps++;
            }

            $clusterEnd = $event->time;
        }

        $bathroomVisits = 0;
        $lastBathroom = null;
        foreach ($inside->where('kind', 'bathroom') as $event) {
            if (! $lastBathroom || $lastBathroom->diffInMinutes($event->time) >= self::BATHROOM_VISIT_GAP_MINUTES) {
                $bathroomVisits++;
            }
            $lastBathroom = $event->time;
        }

        return [
            'date' => $start->toDateString(),
            'start' => $start->toIso8601ZuluString(),
            'end' => $end->toIso8601ZuluString(),
            'inProgress' => $now->lt($end),
            'hasData' => $context->isNotEmpty(),
            'activations' => $inside->count(),
            'getUps' => $getUps,
            'bathroomVisits' => $bathroomVisits,
            'restMinutes' => $rest['minutes'] ?? null,
            'restFrom' => isset($rest) ? $rest['from']->toIso8601ZuluString() : null,
            'restTo' => isset($rest) ? $rest['to']->toIso8601ZuluString() : null,
        ];
    }
}
