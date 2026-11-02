<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\CollectionController;
use App\Http\Controllers\Controller;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReport;
use App\Models\Shift;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    /**
     * Days shown in the activity chart, today included.
     */
    public const DAYS = 7;

    /**
     * The driver's home screen in one call: today's and this week's work, a day-by-day chart,
     * how full the bins in their zone are, open reports and the latest bins they emptied.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $driver = $request->user();
        $timezone = Settings::timezone();
        $today = CarbonImmutable::now($timezone)->startOfDay();
        $from = $today->subDays(self::DAYS - 1);

        $collections = $driver->collections()
            ->where('collected_at', '>=', $from->utc())
            ->get(['id', 'collected_at', 'verified']);

        // Shifts that overlap the period, so one running across midnight still counts.
        $shifts = $driver->shifts()
            ->where(fn ($q) => $q->whereNull('ended_at')->orWhere('ended_at', '>=', $from->utc()))
            ->get(['id', 'started_at', 'ended_at', 'distance_metres']);

        $days = collect(range(0, self::DAYS - 1))->map(function (int $offset) use ($from, $collections, $shifts, $timezone) {
            $day = $from->addDays($offset);
            $date = $day->toDateString();

            return [
                'date' => $date,
                'bins_emptied' => $collections->filter(fn (BinCollection $c) => $c->collected_at->setTimezone($timezone)->toDateString() === $date)->count(),
                'distance_metres' => (int) $shifts->filter(fn (Shift $s) => $s->started_at->setTimezone($timezone)->toDateString() === $date)->sum('distance_metres'),
            ];
        })->all();

        $todayCollections = $collections->filter(fn (BinCollection $c) => $c->collected_at->gte($today->utc()));
        $todayShifts = $shifts->filter(fn (Shift $s) => $s->ended_at === null || $s->ended_at->gte($today->utc()));

        $zoneBins = Bin::query()
            ->when($driver->zone_id, fn ($q, $zone) => $q->where('zone_id', $zone))
            ->get(['id', 'fill_percent', 'last_seen_at']);

        return response()->json([
            'today' => [
                'bins_emptied' => $todayCollections->count(),
                'distance_metres' => (int) $todayShifts->sum('distance_metres'),
                'seconds_on_shift' => $this->secondsOnShift($todayShifts, $today),
            ],
            'week' => [
                'bins_emptied' => $collections->count(),
                'distance_metres' => (int) $shifts->sum('distance_metres'),
                'shifts' => $shifts->count(),
                'seconds_on_shift' => $this->secondsOnShift($shifts, $from),
                // Share of the driver's collections where the truck was seen stopped at the bin.
                'verified_percent' => $this->verifiedPercent($collections),
            ],
            'days' => $days,
            'zone' => [
                'name' => $driver->zone?->name,
                'bins' => $zoneBins->count(),
                'full' => $zoneBins->filter(fn (Bin $bin) => Bin::fillLevel($bin->fill_percent) === Bin::FILL_FULL)->count(),
                'nearly_full' => $zoneBins->filter(fn (Bin $bin) => Bin::fillLevel($bin->fill_percent) === Bin::FILL_NEARLY_FULL)->count(),
                'ok' => $zoneBins->filter(fn (Bin $bin) => Bin::fillLevel($bin->fill_percent) === Bin::FILL_OK)->count(),
                'offline' => $zoneBins->reject(fn (Bin $bin) => $bin->isOnline())->count(),
            ],
            'open_reports' => BinReport::open()->where('user_id', $driver->id)->count(),
            'recent_collections' => $driver->collections()
                ->with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])
                ->latest('collected_at')
                ->limit(5)
                ->get()
                ->map(fn (BinCollection $collection) => CollectionController::present($collection))
                ->all(),
        ]);
    }

    /**
     * Time on shift since `$since`, counting a running shift up to now.
     *
     * @param  iterable<Shift>  $shifts
     */
    protected function secondsOnShift(iterable $shifts, CarbonImmutable $since): int
    {
        $total = 0;

        foreach ($shifts as $shift) {
            $start = $shift->started_at->max($since);
            $total += (int) $start->diffInSeconds($shift->ended_at ?? now(), absolute: true);
        }

        return $total;
    }

    /**
     * @param  iterable<BinCollection>  $collections
     */
    protected function verifiedPercent(iterable $collections): ?int
    {
        $checked = collect($collections)->filter(fn (BinCollection $c) => $c->verified !== null);

        return $checked->isEmpty() ? null : (int) round(100 * $checked->where('verified', true)->count() / $checked->count());
    }
}
