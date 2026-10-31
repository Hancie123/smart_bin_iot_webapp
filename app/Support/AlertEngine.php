<?php

namespace App\Support;

use App\Events\AlertRaised;
use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\Sensor;
use App\Notifications\AlertRaisedNotification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Evaluates every alert rule against current data and keeps the alerts table in step: a newly
 * true condition raises (and notifies) an alert, and a cleared state condition resolves it.
 */
class AlertEngine
{
    protected CarbonImmutable $now;

    protected string $tz;

    public function __construct(protected CareInsights $insights)
    {
        $this->tz = Settings::timezone();
    }

    /**
     * @return array{raised: int, updated: int, resolved: int}
     */
    public function run(?CarbonImmutable $now = null): array
    {
        $this->now = $now ?? CarbonImmutable::now();
        $conditions = collect($this->conditions())->keyBy('key');
        $open = Alert::open()->get()->keyBy('dedupe_key');
        $counts = ['raised' => 0, 'updated' => 0, 'resolved' => 0];

        foreach ($conditions as $key => $condition) {
            if ($alert = $open->get($key)) {
                $alert->update(['message' => $condition['message'], 'data' => $condition['data'] ?? null]);
                $counts['updated']++;

                continue;
            }

            $alert = Alert::create([
                'rule' => $condition['rule'],
                'severity' => $condition['severity'],
                'dedupe_key' => $key,
                'sensor_id' => $condition['sensor_id'] ?? null,
                'room_id' => $condition['room_id'] ?? null,
                'title' => $condition['title'],
                'message' => $condition['message'],
                'data' => $condition['data'] ?? null,
                'triggered_at' => $this->now,
            ]);
            $counts['raised']++;

            $this->notify($alert);
            rescue(function () use ($alert) {
                broadcast(new AlertRaised($alert));
            }, report: false);
        }

        foreach ($open as $key => $alert) {
            if (! $conditions->has($key)) {
                $alert->forceFill(['resolved_at' => $this->now])->save();
                $counts['resolved']++;
            }
        }

        if ($counts['resolved'] > 0) {
            rescue(function () {
                broadcast(new AlertsChanged);
            }, report: false);
        }

        return $counts;
    }

    /**
     * Every condition that is true right now.
     *
     * @return list<array<string, mixed>>
     */
    protected function conditions(): array
    {
        $listener = ListenerStatus::status();
        $conditions = [];

        if (! $listener['online']) {
            $conditions[] = [
                'key' => 'listener',
                'rule' => 'listener_offline',
                'severity' => Alert::SEVERITY_CRITICAL,
                'title' => 'Data collection stopped',
                'message' => $listener['heartbeatAt']
                    ? 'The MQTT listener last checked in at '.$this->local($listener['heartbeatAt']).'. Sensor data is not being saved.'
                    : 'The MQTT listener has never checked in. Start `php artisan smart_bin:mqtt-listen`.',
            ];
        }

        $sensors = Sensor::with('room')->get();

        foreach ($sensors as $sensor) {
            $name = $sensor->room?->name ? "{$sensor->device_id} ({$sensor->room->name})" : $sensor->device_id;

            if (! SensorAnalytics::isOnline($sensor, $this->now)) {
                $conditions[] = [
                    'key' => "offline:{$sensor->id}",
                    'rule' => 'sensor_offline',
                    'severity' => Alert::SEVERITY_WARNING,
                    'sensor_id' => $sensor->id,
                    'room_id' => $sensor->room_id,
                    'title' => 'Sensor offline',
                    'message' => "{$name} has not reported since ".($sensor->last_seen_at ? $this->local($sensor->last_seen_at) : 'it was registered').'.',
                ];
            }

            if ($sensor->battery !== null && $sensor->battery <= (int) Settings::get('low_battery')) {
                $conditions[] = [
                    'key' => "battery:{$sensor->id}",
                    'rule' => 'low_battery',
                    'severity' => Alert::SEVERITY_WARNING,
                    'sensor_id' => $sensor->id,
                    'room_id' => $sensor->room_id,
                    'title' => 'Low sensor battery',
                    'message' => "{$name} battery is at {$sensor->battery}%. Replace it soon to avoid gaps in monitoring.",
                    'data' => ['battery' => $sensor->battery],
                ];
            }
        }

        $conditions = [...$conditions, ...$this->coldRooms($sensors)];

        // Activity rules are meaningless while data isn't being collected.
        if ($listener['online'] && $sensors->contains(fn ($s) => $s->type !== Sensor::TYPE_ENVIRONMENT)) {
            $conditions = [...$conditions, ...$this->activityConditions()];
        }

        return $conditions;
    }

    /**
     * @return list<array<string, mixed>>
     */
    protected function coldRooms($sensors): array
    {
        $threshold = (float) Settings::get('cold_threshold');
        $minutes = (int) Settings::get('cold_minutes');
        $conditions = [];

        $windows = collect(DB::select(<<<'SQL'
            SELECT sensor_id, max(temperature) AS warmest, min(temperature) AS coldest, min(time) AS first_reading
            FROM environment_readings
            WHERE time >= ? AND temperature IS NOT NULL
            GROUP BY sensor_id
            SQL, [$this->now->subMinutes($minutes)]))->keyBy('sensor_id');

        foreach ($sensors->where('type', Sensor::TYPE_ENVIRONMENT) as $sensor) {
            $window = $windows[$sensor->id] ?? null;

            // Cold for the whole window: even the warmest reading is below the threshold, and the
            // readings cover at least half the window so one early reading can't trigger it.
            if ($window && $window->warmest < $threshold
                && CarbonImmutable::parse($window->first_reading)->lte($this->now->subMinutes(intdiv($minutes, 2)))) {
                $where = $sensor->room?->name ?? $sensor->device_id;
                $conditions[] = [
                    'key' => "cold:{$sensor->id}",
                    'rule' => 'cold_room',
                    'severity' => Alert::SEVERITY_WARNING,
                    'sensor_id' => $sensor->id,
                    'room_id' => $sensor->room_id,
                    'title' => "Cold room: {$where}",
                    'message' => sprintf('%s has stayed below %s°C for %d minutes (now %.1f°C).', $where, $threshold, $minutes, $window->coldest),
                    'data' => ['temperature' => (float) $window->coldest],
                ];
            }
        }

        return $conditions;
    }

    /**
     * @return list<array<string, mixed>>
     */
    protected function activityConditions(): array
    {
        $local = $this->now->setTimezone($this->tz);
        $isNight = Settings::isNightHour($local->hour);
        $conditions = [];

        // Inactivity: only daytime minutes count, so a full night's sleep never triggers it.
        if (! $isNight) {
            $hours = (int) Settings::get('inactivity_hours');
            $dayStart = $local->startOfDay()->setHour((int) Settings::get('night_end'));
            $last = $this->insights->activationEvents($this->now->subDays(2), $this->now)->last()?->time;
            $quietSince = $last && $last->gt($dayStart) ? $last : $dayStart;

            if ($quietSince->diffInMinutes($local) >= $hours * 60) {
                $conditions[] = [
                    'key' => 'inactivity:'.$local->toDateString(),
                    'rule' => 'inactivity',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => 'No movement detected',
                    'message' => sprintf(
                        'No motion anywhere in the home since %s (%s). Please check in.',
                        $quietSince->format('H:i'),
                        $quietSince->diffForHumans($local, ['syntax' => CarbonImmutable::DIFF_ABSOLUTE]),
                    ),
                ];
            }

            $routine = $this->insights->routineComparison($this->now);
            $percent = (int) Settings::get('low_activity_percent');
            if ($routine['baselineDays'] >= 3 && $routine['typicalSoFar'] >= 10
                && $routine['todaySoFar'] < $routine['typicalSoFar'] * $percent / 100) {
                $conditions[] = [
                    'key' => 'low_activity:'.$local->toDateString(),
                    'rule' => 'low_activity',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => 'Less activity than usual',
                    'message' => sprintf(
                        '%d activations so far today, against a typical %d by this time (%d%%).',
                        $routine['todaySoFar'],
                        round($routine['typicalSoFar']),
                        round($routine['todaySoFar'] / $routine['typicalSoFar'] * 100),
                    ),
                    'data' => $routine,
                ];
            }
        }

        // Night-time motion: one alert per night, kept active until midday after the night.
        if (Settings::get('night_motion_alerts')) {
            $night = $this->insights->nights(1, $this->now)[0];
            $visibleUntil = CarbonImmutable::parse($night['end'])->setTimezone($this->tz)->setHour(12);

            if ($night['activations'] > 0 && $this->now->lt($visibleUntil)) {
                $conditions[] = [
                    'key' => 'night:'.$night['date'],
                    'rule' => 'night_motion',
                    'severity' => Alert::SEVERITY_INFO,
                    'title' => 'Night-time activity',
                    'message' => sprintf(
                        '%d activations during the night, %d get-up%s and %d bathroom visit%s.',
                        $night['activations'],
                        $night['getUps'],
                        $night['getUps'] === 1 ? '' : 's',
                        $night['bathroomVisits'],
                        $night['bathroomVisits'] === 1 ? '' : 's',
                    ),
                    'data' => $night,
                ];
            }
        }

        return $conditions;
    }

    protected function notify(Alert $alert): void
    {
        if (Alert::severityRank($alert->severity) < Alert::severityRank(Settings::get('notify_min_severity'))) {
            return;
        }

        try {
            if (AlertRaisedNotification::send($alert)) {
                $alert->forceFill(['notified_at' => now()])->save();
            }
        } catch (Throwable $e) {
            Log::warning('Smart Bin alert notification failed', ['alert' => $alert->id, 'exception' => $e]);
        }
    }

    protected function local($time): string
    {
        return CarbonImmutable::parse($time)->setTimezone($this->tz)->format('j M H:i');
    }
}
