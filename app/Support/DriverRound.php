<?php

namespace App\Support;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * A driver's work for today: the bins in their zone that need emptying (full enough now, or
 * forecast to be full before the day ends) and what they emptied already. Shared by the web
 * Today page and the driver app.
 */
class DriverRound
{
    /**
     * @return array{due: Collection<int, Bin>, emptied: Collection<int, BinCollection>, forecasts: array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>, threshold: int}
     */
    public static function for(User $user, ?string $wasteType = null): array
    {
        $now = CarbonImmutable::now(Settings::timezone());
        $startOfDay = $now->startOfDay();
        $hoursLeft = $now->diffInMinutes($startOfDay->addDay(), absolute: true) / 60;
        $threshold = (int) Settings::get('route_fill_threshold');

        $forecasts = FillForecast::all();
        $zoneBins = Bin::with('zone:id,name')
            ->when($user->zone_id, fn ($q, $zone) => $q->where('zone_id', $zone))
            ->when($wasteType, fn ($q, $type) => $q->where('waste_type', $type))
            ->get();

        // A bin emptied today is done, even if a stale reading still says it is full.
        $emptied = BinCollection::with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])
            ->whereIn('bin_id', $zoneBins->modelKeys())
            ->where('collected_at', '>=', $startOfDay->utc())
            ->latest('collected_at')
            ->get();
        $done = $emptied->pluck('bin_id')->flip();

        $due = $zoneBins
            ->reject(fn (Bin $bin) => $done->has($bin->id))
            ->filter(function (Bin $bin) use ($threshold, $hoursLeft, $forecasts) {
                if ($bin->fill_percent !== null && $bin->fill_percent >= $threshold) {
                    return true;
                }

                $hours = $forecasts[$bin->id]['hoursToFull'] ?? null;

                return $hours !== null && $hours <= $hoursLeft;
            })
            ->values();

        return ['due' => $due, 'emptied' => $emptied, 'forecasts' => $forecasts, 'threshold' => $threshold];
    }
}
