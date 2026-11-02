<?php

namespace App\Support;

use App\Events\AlertRaised;
use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinReading;
use App\Models\BinReport;
use App\Models\Incident;
use App\Models\Shift;
use App\Notifications\AlertRaisedNotification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Evaluates every alert rule against current data and keeps the alerts table in step: a newly
 * true condition raises (and notifies) an alert, and a cleared state condition resolves it. An
 * alert resolved by hand is snoozed: its condition is not raised again until it has cleared.
 */
class AlertEngine
{
    /**
     * How far back a sudden temperature rise or gas spike is measured from.
     */
    public const FIRE_WINDOW_MINUTES = 30;

    /**
     * Gas at least this many times its recent low counts as a spike.
     */
    public const FIRE_GAS_FACTOR = 2;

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
        $snoozed = Alert::snoozed()->get()->groupBy('dedupe_key');
        $counts = ['raised' => 0, 'updated' => 0, 'resolved' => 0];

        foreach ($conditions as $key => $condition) {
            if ($alert = $open->get($key)) {
                $alert->update(['message' => $condition['message'], 'data' => $condition['data'] ?? null]);
                $counts['updated']++;

                continue;
            }

            // Resolved by hand while still true: stay quiet until the condition clears.
            if ($snoozed->has($key)) {
                continue;
            }

            $alert = Alert::create([
                'rule' => $condition['rule'],
                'severity' => $condition['severity'],
                'dedupe_key' => $key,
                'bin_id' => $condition['bin_id'] ?? null,
                'title' => $condition['title'],
                'message' => $condition['message'],
                'data' => $condition['data'] ?? null,
                'triggered_at' => $this->now,
            ]);
            $counts['raised']++;

            $this->notify($alert);

            if ($alert->rule === 'bin_full' && $alert->bin) {
                DriverPush::binFull($alert->bin);
            }
            rescue(function () use ($alert) {
                broadcast(new AlertRaised($alert));
            }, report: false);
        }

        foreach ($open as $key => $alert) {
            if (! $conditions->has($key)) {
                $alert->forceFill(['resolved_at' => $this->now, 'condition_cleared_at' => $this->now])->save();
                $counts['resolved']++;
            }
        }

        $cleared = $snoozed->keys()->reject(fn (string $key) => $conditions->has($key))->all();
        if ($cleared !== []) {
            Alert::snoozed()->whereIn('dedupe_key', $cleared)->update(['condition_cleared_at' => $this->now]);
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

        return [...$conditions, ...$this->binConditions(), ...$this->reportConditions(), ...$this->incidentConditions(), ...$this->vehicleCheckConditions()];
    }

    /**
     * Per-bin rules. Fill, odour, fire and device health use the latest reading, so an emptied
     * bin, a righted bin or a fresh battery resolves its alert on the next message.
     *
     * @return list<array<string, mixed>>
     */
    protected function binConditions(): array
    {
        $conditions = [];
        $forecasts = FillForecast::all();
        $baselines = $this->fireBaselines();
        $forecastHours = (float) Settings::get('forecast_alert_hours');

        foreach (Bin::all() as $bin) {
            $where = $bin->address ? " ({$bin->address})" : '';
            $about = ['bin_id' => $bin->id];

            if (! $bin->isOnline($this->now)) {
                $conditions[] = [
                    'key' => "bin_offline:{$bin->id}",
                    'rule' => 'bin_offline',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Bin offline: {$bin->name}",
                    'message' => "{$bin->name} ({$bin->code}) has not reported since ".($bin->last_seen_at ? $this->local($bin->last_seen_at) : 'it was added').'.',
                    ...$about,
                ];

                // Stale readings would only raise misleading alerts.
                continue;
            }

            if (Bin::fillLevel($bin->fill_percent) === Bin::FILL_FULL) {
                $conditions[] = [
                    'key' => "bin_full:{$bin->id}",
                    'rule' => 'bin_full',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => "Bin full: {$bin->name}",
                    'message' => "{$bin->name} is {$bin->fill_percent}% full and needs emptying{$where}.",
                    'data' => ['fill_percent' => $bin->fill_percent],
                    ...$about,
                ];
            } elseif (($forecast = $forecasts[$bin->id] ?? null) && $forecast['hoursToFull'] !== null && $forecast['hoursToFull'] <= $forecastHours) {
                $conditions[] = [
                    'key' => "bin_filling:{$bin->id}",
                    'rule' => 'bin_filling',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Full soon: {$bin->name}",
                    'message' => sprintf(
                        '%s is %d%% full and filling at %s%% an hour; it will be full by %s%s.',
                        $bin->name,
                        $bin->fill_percent,
                        $forecast['ratePerHour'],
                        $this->local($forecast['fullAt'], 'D H:i'),
                        $where,
                    ),
                    'data' => $forecast,
                    ...$about,
                ];
            }

            if ($fire = $this->fireRisk($bin, $baselines[$bin->id] ?? null)) {
                $conditions[] = [
                    'key' => "bin_fire:{$bin->id}",
                    'rule' => 'bin_fire',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => "Fire risk: {$bin->name}",
                    'message' => "{$bin->name}{$where}: {$fire}. Check the bin now.",
                    'data' => ['temperature' => $bin->temperature, 'gas_ppm' => $bin->gas_ppm],
                    ...$about,
                ];
            } elseif ($bin->currentOdour($this->now)['level'] === Bin::ODOUR_STRONG) {
                // A fire also smells, but the fire alert already says so more urgently.
                $hours = $bin->hoursSinceEmptied($this->now);
                $conditions[] = [
                    'key' => "bin_odour:{$bin->id}",
                    'rule' => 'bin_odour',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Strong odour: {$bin->name}",
                    'message' => sprintf(
                        '%s gas reading is %d ppm%s%s.',
                        $bin->name,
                        $bin->gas_ppm,
                        $bin->temperature !== null ? sprintf(' at %.1f°C', $bin->temperature) : '',
                        $hours !== null ? sprintf(', %d hours since it was emptied', $hours) : '',
                    ),
                    'data' => ['gas_ppm' => $bin->gas_ppm, 'temperature' => $bin->temperature, 'waste_type' => $bin->waste_type],
                    ...$about,
                ];
            }

            if ($bin->tilted) {
                $conditions[] = [
                    'key' => "bin_tilted:{$bin->id}",
                    'rule' => 'bin_tilted',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => "Bin knocked over: {$bin->name}",
                    'message' => "The tilt sensor in {$bin->name} says it has been knocked over or tampered with{$where}.",
                    ...$about,
                ];
            }

            if ($bin->hasMoved()) {
                $conditions[] = [
                    'key' => "bin_moved:{$bin->id}",
                    'rule' => 'bin_moved',
                    'severity' => Alert::SEVERITY_CRITICAL,
                    'title' => "Bin moved: {$bin->name}",
                    'message' => sprintf('%s is %s from where it belongs. It may have been stolen or misplaced.', $bin->name, self::distance($bin->metresFromHome())),
                    'data' => ['metres' => $bin->metresFromHome(), 'latitude' => $bin->latitude, 'longitude' => $bin->longitude],
                    ...$about,
                ];
            }

            if ($bin->hasLowBattery()) {
                $conditions[] = [
                    'key' => "bin_battery:{$bin->id}",
                    'rule' => 'bin_battery_low',
                    'severity' => Alert::SEVERITY_WARNING,
                    'title' => "Low battery: {$bin->name}",
                    'message' => "The device in {$bin->name} is at {$bin->battery}% battery. Replace or charge it before the bin goes offline.",
                    'data' => ['battery' => $bin->battery],
                    ...$about,
                ];
            }
        }

        return $conditions;
    }

    /**
     * Problems drivers reported at bins (damaged, overflowing...), open until an admin resolves
     * the report. Overflowing bins are urgent; the rest are warnings.
     *
     * @return list<array<string, mixed>>
     */
    protected function reportConditions(): array
    {
        return BinReport::open()->with(['bin:id,name,address', 'user:id,name'])->get()->map(fn (BinReport $report) => [
            'key' => "bin_report:{$report->id}",
            'rule' => 'bin_report',
            'severity' => $report->kind === 'overflowing' ? Alert::SEVERITY_CRITICAL : Alert::SEVERITY_WARNING,
            'title' => ucfirst($report->kind)." bin reported: {$report->bin->name}",
            'message' => trim(($report->user ? "{$report->user->name} reported it" : 'Reported').($report->note ? ": {$report->note}" : '.').($report->photo_path ? ' A photo is attached.' : '')),
            'data' => ['report_id' => $report->id],
            'bin_id' => $report->bin_id,
        ])->all();
    }

    /**
     * SOS calls and incidents from drivers, open until an admin resolves them. An SOS, an
     * accident, an injury or a threat is critical; the rest are warnings.
     *
     * @return list<array<string, mixed>>
     */
    protected function incidentConditions(): array
    {
        return Incident::open()->with(['user:id,name', 'truck:id,name,plate'])->get()->map(function (Incident $incident) {
            $who = $incident->user?->name ?? 'A driver';
            $truck = $incident->truck ? " in {$incident->truck->name} ({$incident->truck->plate})" : '';
            $where = $incident->latitude !== null
                ? sprintf(' Location: %.5f, %.5f%s.', $incident->latitude, $incident->longitude, $incident->accuracy_m ? " (±{$incident->accuracy_m} m)" : '')
                : ' Their location is unknown.';

            return [
                'key' => "incident:{$incident->id}",
                'rule' => 'incident',
                'severity' => in_array($incident->kind, Incident::URGENT, true) ? Alert::SEVERITY_CRITICAL : Alert::SEVERITY_WARNING,
                'title' => $incident->kind === Incident::KIND_SOS ? "SOS from {$who}" : "{$incident->label()} reported by {$who}",
                'message' => "{$who}{$truck} reported it at ".$this->local($incident->created_at, 'H:i').($incident->note ? ": {$incident->note}." : '.').$where,
                'data' => ['incident_id' => $incident->id, 'latitude' => $incident->latitude, 'longitude' => $incident->longitude],
            ];
        })->all();
    }

    /**
     * Trucks whose latest vehicle check found a problem. The alert stays until a later shift's
     * check passes, so a fault isn't forgotten when the shift ends.
     *
     * @return list<array<string, mixed>>
     */
    protected function vehicleCheckConditions(): array
    {
        $latest = Shift::whereNotNull('checklist')->selectRaw('max(id) AS id')->groupBy('truck_id')->pluck('id');

        return Shift::with(['truck:id,name,plate', 'driver:id,name'])->whereIn('id', $latest)->get()
            ->filter(fn (Shift $shift) => $shift->truck && $shift->checklistProblems())
            ->map(fn (Shift $shift) => [
                'key' => "vehicle_check:{$shift->truck_id}",
                'rule' => 'vehicle_check',
                'severity' => Alert::SEVERITY_WARNING,
                'title' => "Vehicle check problem: {$shift->truck->name} ({$shift->truck->plate})",
                'message' => ($shift->driver?->name ?? 'The driver').' reported at the start of the shift on '.$this->local($shift->started_at).': '
                    .implode('; ', array_map(fn (array $entry) => Shift::CHECKLIST_LABELS[$entry['item']].($entry['note'] ? " ({$entry['note']})" : ''), $shift->checklistProblems())).'.',
                'data' => ['shift_id' => $shift->id, 'truck_id' => $shift->truck_id],
            ])->values()->all();
    }

    /**
     * The coolest temperature and lowest gas each bin reported over the fire window: the
     * baseline a sudden rise is measured against.
     *
     * @return array<int, BinReading>
     */
    protected function fireBaselines(): array
    {
        return BinReading::where('time', '>=', $this->now->subMinutes(self::FIRE_WINDOW_MINUTES))
            ->groupBy('bin_id')
            ->selectRaw('bin_id, min(temperature) AS min_temperature, min(gas_ppm) AS min_gas')
            ->get()
            ->keyBy('bin_id')
            ->all();
    }

    /**
     * Why the bin looks like it is smouldering, or null: very hot or heating fast, together with
     * gas well above where it was and past the moderate odour level. Heat alone is a sunny day
     * and gas alone is rubbish; together they are a hazard.
     */
    protected function fireRisk(Bin $bin, ?BinReading $baseline): ?string
    {
        if ($bin->temperature === null || $bin->gas_ppm === null) {
            return null;
        }

        $baseTemperature = $baseline?->min_temperature !== null ? (float) $baseline->min_temperature : null;
        $baseGas = $baseline?->min_gas !== null ? (float) $baseline->min_gas : null;
        $rise = $baseTemperature === null ? 0 : $bin->temperature - $baseTemperature;

        $hot = $bin->temperature >= (float) Settings::get('fire_temperature');
        $heating = $rise >= (float) Settings::get('fire_temperature_rise');

        [$moderatePpm] = Bin::odourThresholds($bin->waste_type ?? Bin::WASTE_GENERAL);
        $spike = $bin->gas_ppm >= $moderatePpm && ($baseGas === null || $baseGas <= 0 || $bin->gas_ppm >= $baseGas * self::FIRE_GAS_FACTOR);

        if (! ($hot || $heating) || ! $spike) {
            return null;
        }

        return sprintf(
            '%.1f°C%s with gas at %d ppm%s',
            $bin->temperature,
            $heating ? sprintf(' (up %.0f°C in %d minutes)', $rise, self::FIRE_WINDOW_MINUTES) : '',
            $bin->gas_ppm,
            $baseGas ? sprintf(' (from %d)', $baseGas) : '',
        );
    }

    protected static function distance(?int $metres): string
    {
        return $metres >= 1000 ? sprintf('%.1f km', $metres / 1000) : "{$metres} m";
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

    protected function local($time, string $format = 'j M H:i'): string
    {
        return CarbonImmutable::parse($time)->setTimezone($this->tz)->format($format);
    }
}
