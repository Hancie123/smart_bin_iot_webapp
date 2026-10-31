<?php

namespace App\Support;

use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * One local day of bins at a glance: how full each got, how often it was emptied, odour, and
 * alerts. Shared by the Daily summary page, the morning email and the Telegram digest.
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

        $readings = BinReading::whereBetween('time', [$start->utc(), $until->utc()])
            ->orderBy('time')
            ->get(['bin_id', 'time', 'fill_percent', 'temperature', 'gas_ppm'])
            ->groupBy('bin_id');

        $bins = Bin::with('zone:id,name')->orderBy('name')->get()
            ->map(fn (Bin $bin) => $this->binDay($bin, $readings->get($bin->id, collect())))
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
     * @param  Collection<int, BinReading>  $readings
     * @return array<string, mixed>
     */
    protected function binDay(Bin $bin, $readings): array
    {
        $fills = $readings->pluck('fill_percent')->filter(fn ($fill) => $fill !== null)->values();
        $gas = $readings->pluck('gas_ppm')->filter(fn ($value) => $value !== null);
        $temperatures = $readings->pluck('temperature')->filter(fn ($value) => $value !== null);

        $emptied = 0;
        for ($i = 1; $i < $fills->count(); $i++) {
            if ($fills[$i - 1] - $fills[$i] >= BinCollection::EMPTIED_DROP_PERCENT) {
                $emptied++;
            }
        }

        $maxFill = $fills->max();
        $maxGas = $gas->isEmpty() ? null : round((float) $gas->max());
        $avgTemperature = $temperatures->isEmpty() ? null : round((float) $temperatures->avg(), 1);

        return [
            'id' => $bin->id,
            'name' => $bin->name,
            'code' => $bin->code,
            'wasteType' => $bin->waste_type,
            'zoneName' => $bin->zone?->name,
            'readings' => $readings->count(),
            'maxFill' => $maxFill,
            'lastFill' => $fills->last(),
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
