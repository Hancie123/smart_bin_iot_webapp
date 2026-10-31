<?php

namespace App\Support;

use App\Events\AlertRaised;
use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\Bin;
use App\Notifications\AlertRaisedNotification;
use Carbon\CarbonImmutable;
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

    public function __construct()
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
                    ? 'The MQTT listener last checked in at '.$this->local($listener['heartbeatAt']).'. Bin readings are not being saved.'
                    : 'The MQTT listener has never checked in. Start `php artisan smart_bin:mqtt-listen`.',
            ];
        }

        return [...$conditions, ...$this->binConditions()];
    }

    /**
     * Full bins, strong odours and bins whose device has gone quiet. Fill and odour use the
     * latest reading, so an emptied or aired bin resolves its alert on the next message.
     *
     * @return list<array<string, mixed>>
     */
    protected function binConditions(): array
    {
        $conditions = [];

        foreach (Bin::all() as $bin) {
            if (! $bin->isOnline($this->now)) {
                $conditions[] = [
                    'key' => "bin_offline:{$bin->id}",
                    'rule' => 'bin_offline',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Bin offline: {$bin->name}",
                    'message' => "{$bin->name} ({$bin->code}) has not reported since ".($bin->last_seen_at ? $this->local($bin->last_seen_at) : 'it was added').'.',
                ];

                // Stale fill and odour readings would only raise misleading alerts.
                continue;
            }

            if (Bin::fillLevel($bin->fill_percent) === Bin::FILL_FULL) {
                $conditions[] = [
                    'key' => "bin_full:{$bin->id}",
                    'rule' => 'bin_full',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => "Bin full: {$bin->name}",
                    'message' => "{$bin->name} is {$bin->fill_percent}% full and needs emptying".($bin->address ? " ({$bin->address})." : '.'),
                    'data' => ['bin_id' => $bin->id, 'fill_percent' => $bin->fill_percent],
                ];
            }

            if (Bin::odourLevel($bin->gas_ppm, $bin->temperature) === Bin::ODOUR_STRONG) {
                $conditions[] = [
                    'key' => "bin_odour:{$bin->id}",
                    'rule' => 'bin_odour',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Strong odour: {$bin->name}",
                    'message' => sprintf(
                        '%s gas reading is %d ppm%s.',
                        $bin->name,
                        $bin->gas_ppm,
                        $bin->temperature !== null ? sprintf(' at %.1f°C', $bin->temperature) : '',
                    ),
                    'data' => ['bin_id' => $bin->id, 'gas_ppm' => $bin->gas_ppm, 'temperature' => $bin->temperature],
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
