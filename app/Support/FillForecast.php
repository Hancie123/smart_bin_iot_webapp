<?php

namespace App\Support;

use App\Models\Bin;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * When each bin will be full, from a straight-line fit of its fill over the last two days (or
 * since it was last emptied, if that is more recent). The fit runs in SQL so a bin reporting
 * every few seconds never loads its readings into PHP.
 */
class FillForecast
{
    /**
     * Hours of history the trend is fitted to.
     */
    public const WINDOW_HOURS = 48;

    /**
     * Forecasts further out than this are too uncertain to show.
     */
    public const HORIZON_HOURS = 24 * 7;

    /**
     * Slower than this (fill points per hour) counts as not filling.
     */
    public const MIN_RATE = 0.1;

    protected const CACHE_KEY = 'smart_bin.fill_forecasts';

    protected const CACHE_SECONDS = 120;

    /**
     * Every bin's forecast, cached briefly since pages refresh every few seconds.
     *
     * @return array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>
     */
    public static function all(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, fn () => (new self)->compute(CarbonImmutable::now()));
    }

    /**
     * Drop the cached forecasts, e.g. after a bin is emptied.
     */
    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * @return array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>
     */
    public function compute(CarbonImmutable $now): array
    {
        $since = $now->subHours(self::WINDOW_HOURS);
        $epoch = DB::connection()->getDriverName() === 'sqlite'
            ? "CAST(strftime('%s', r.time) AS REAL)"
            : 'EXTRACT(EPOCH FROM r.time)';

        // Least-squares sums with x in hours since the window started, so the squares stay small.
        $rows = DB::select(<<<SQL
            SELECT bin_id, count(*) AS n, sum(x) AS sx, sum(y) AS sy, sum(x * x) AS sxx, sum(x * y) AS sxy, min(x) AS x0, max(x) AS x1
            FROM (
                SELECT r.bin_id, r.fill_percent AS y, ({$epoch} - ?) / 3600.0 AS x
                FROM bin_readings r
                JOIN bins b ON b.id = r.bin_id
                WHERE r.time >= ? AND r.fill_percent IS NOT NULL
                  AND (b.last_emptied_at IS NULL OR r.time >= b.last_emptied_at)
            ) t
            GROUP BY bin_id
            SQL, [$since->getTimestamp(), $since]);

        $fullPercent = (int) Settings::get('bin_full_percent');
        $current = Bin::pluck('fill_percent', 'id');
        $forecasts = [];

        foreach ($rows as $row) {
            $rate = self::slope((int) $row->n, (float) $row->sx, (float) $row->sy, (float) $row->sxx, (float) $row->sxy, (float) $row->x1 - (float) $row->x0);
            $fill = $current[$row->bin_id] ?? null;
            $hours = match (true) {
                $fill === null || $rate === null => null,
                $fill >= $fullPercent => 0.0,
                default => ($fullPercent - $fill) / $rate,
            };

            if ($hours !== null && $hours > self::HORIZON_HOURS) {
                $hours = null;
            }

            $forecasts[$row->bin_id] = [
                'ratePerHour' => $rate === null ? null : round($rate, 1),
                'hoursToFull' => $hours === null ? null : round($hours, 1),
                'fullAt' => $hours === null ? null : $now->addMinutes((int) round($hours * 60))->toIso8601ZuluString(),
            ];
        }

        return $forecasts;
    }

    /**
     * Fill points per hour, or null when there is too little history (fewer than three
     * readings, or under an hour of them) or the bin is not filling.
     */
    public static function slope(int $n, float $sx, float $sy, float $sxx, float $sxy, float $spanHours): ?float
    {
        $denominator = $n * $sxx - $sx * $sx;

        if ($n < 3 || $spanHours < 1 || abs($denominator) < 1e-9) {
            return null;
        }

        $rate = ($n * $sxy - $sx * $sy) / $denominator;

        return $rate >= self::MIN_RATE ? $rate : null;
    }

    /**
     * Each bin's average fill over the last week, for the hotspot map.
     *
     * @return array<int, int>
     */
    public static function weekAverages(): array
    {
        return Cache::remember('smart_bin.week_fill_averages', 600, fn () => DB::table('bin_readings')
            ->where('time', '>=', now()->subDays(7))
            ->whereNotNull('fill_percent')
            ->groupBy('bin_id')
            ->selectRaw('bin_id, avg(fill_percent) AS average')
            ->pluck('average', 'bin_id')
            ->map(fn ($average) => (int) round((float) $average))
            ->all());
    }
}
