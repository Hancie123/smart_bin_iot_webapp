<?php

namespace App\Support;

use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * One local day of bins at a glance: how full each got, how often it was emptied (from the
 * collection log, so the two always agree), odour, and alerts. Shared by the Daily summary
 * page, the morning email and the Telegram digest.
 */
class DailySummary
{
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

        $window = [$start->utc(), $until->utc()];
        $days = $this->readingStats($window);
        $emptied = BinCollection::whereBetween('collected_at', $window)
            ->groupBy('bin_id')
            ->selectRaw('bin_id, count(*) AS emptied')
            ->pluck('emptied', 'bin_id');

        $bins = Bin::with('zone:id,name')->orderBy('name')->get()
            ->map(fn (Bin $bin) => $this->binDay($bin, $days[$bin->id] ?? null, (int) ($emptied[$bin->id] ?? 0)))
            ->sortByDesc(fn ($bin) => $bin['maxFill'] ?? -1)
            ->values();

        $alerts = Alert::whereBetween('triggered_at', [$start->utc(), $until->utc()])
            ->orderByDesc('triggered_at')
            ->get(['id', 'severity', 'title', 'message', 'triggered_at', 'resolved_at']);

        return [
            'date' => $start->toDateString(),
            'label' => $start->format('l j F Y'),
            'complete' => $end->lte($now),
            'totals' => [
                'bins' => $bins->count(),
                'reporting' => $bins->where('readings', '>', 0)->count(),
                'reachedFull' => $bins->where('reachedFull', true)->count(),
                'emptied' => $bins->sum('emptied'),
                'strongOdour' => $bins->where('odourLevel', Bin::ODOUR_STRONG)->count(),
            ],
            'bins' => $bins->all(),
            'zones' => $this->zones($bins),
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

    /**
     * Each bin's readings over the window, summed up in the database so a busy day never loads
     * its readings into PHP.
     *
     * @param  array{0: CarbonImmutable, 1: CarbonImmutable}  $window
     * @return array<int, array{readings: int, maxFill: ?int, lastFill: ?int, maxGas: ?float, avgTemperature: ?float}>
     */
    protected function readingStats(array $window): array
    {
        $lastFills = BinReading::query()
            ->joinSub(
                BinReading::whereBetween('time', $window)->whereNotNull('fill_percent')->groupBy('bin_id')->selectRaw('bin_id, max(time) AS last_time'),
                'latest',
                fn ($join) => $join->on('bin_readings.bin_id', '=', 'latest.bin_id')->on('bin_readings.time', '=', 'latest.last_time'),
            )
            ->whereNotNull('bin_readings.fill_percent')
            ->pluck('bin_readings.fill_percent', 'bin_readings.bin_id');

        return BinReading::whereBetween('time', $window)
            ->groupBy('bin_id')
            ->selectRaw('bin_id, count(*) AS readings, max(fill_percent) AS max_fill, max(gas_ppm) AS max_gas, avg(temperature) AS avg_temperature')
            ->toBase()
            ->get()
            ->mapWithKeys(fn (object $row) => [$row->bin_id => [
                'readings' => (int) $row->readings,
                'maxFill' => $row->max_fill === null ? null : (int) $row->max_fill,
                'lastFill' => isset($lastFills[$row->bin_id]) ? (int) $lastFills[$row->bin_id] : null,
                'maxGas' => $row->max_gas === null ? null : round((float) $row->max_gas),
                'avgTemperature' => $row->avg_temperature === null ? null : round((float) $row->avg_temperature, 1),
            ]])
            ->all();
    }

    /**
     * @param  array{readings: int, maxFill: ?int, lastFill: ?int, maxGas: ?float, avgTemperature: ?float}|null  $day
     * @return array<string, mixed>
     */
    protected function binDay(Bin $bin, ?array $day, int $emptied): array
    {
        $maxFill = $day['maxFill'] ?? null;
        $maxGas = $day['maxGas'] ?? null;
        $avgTemperature = $day['avgTemperature'] ?? null;

        return [
            'id' => $bin->id,
            'name' => $bin->name,
            'code' => $bin->code,
            'wasteType' => $bin->waste_type,
            'zoneName' => $bin->zone?->name,
            'readings' => $day['readings'] ?? 0,
            'maxFill' => $maxFill,
            'lastFill' => $day['lastFill'] ?? null,
            'reachedFull' => Bin::fillLevel($maxFill) === Bin::FILL_FULL,
            'emptied' => $emptied,
            'maxGas' => $maxGas,
            'avgTemperature' => $avgTemperature,
            'odourLevel' => Bin::odourLevel($maxGas, $avgTemperature, $bin->waste_type ?? Bin::WASTE_GENERAL),
        ];
    }

    /**
     * The day per zone, so areas can be compared side by side. Bins without a zone are grouped
     * as "No zone"; the list is empty when no zones are set up.
     *
     * @param  Collection<int, array<string, mixed>>  $bins
     * @return list<array<string, mixed>>
     */
    protected function zones(Collection $bins): array
    {
        if ($bins->every(fn (array $bin) => $bin['zoneName'] === null)) {
            return [];
        }

        return $bins->groupBy(fn (array $bin) => $bin['zoneName'] ?? '')
            ->map(function (Collection $group, string $zone) {
                $peaks = $group->pluck('maxFill')->filter(fn ($fill) => $fill !== null);

                return [
                    'name' => $zone === '' ? null : $zone,
                    'bins' => $group->count(),
                    'reporting' => $group->where('readings', '>', 0)->count(),
                    'reachedFull' => $group->where('reachedFull', true)->count(),
                    'emptied' => $group->sum('emptied'),
                    'averagePeakFill' => $peaks->isEmpty() ? null : (int) round($peaks->avg()),
                    'strongOdour' => $group->where('odourLevel', Bin::ODOUR_STRONG)->count(),
                ];
            })
            ->sortBy(fn (array $zone) => [$zone['name'] === null, $zone['name']])
            ->values()
            ->all();
    }
}
