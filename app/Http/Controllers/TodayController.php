<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Support\FillForecast;
use App\Support\RoutePlanner;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TodayController extends Controller
{
    /**
     * A driver's day: the bins in their zone that need emptying today (full enough now, or
     * forecast to be full before the day ends) in driving order, and what was emptied already.
     */
    public function __invoke(Request $request, RoutePlanner $planner): Response
    {
        $user = $request->user();
        $type = in_array($request->query('type'), Bin::WASTE_TYPES, true) ? $request->query('type') : null;
        $now = CarbonImmutable::now(Settings::timezone());
        $startOfDay = $now->startOfDay();
        $hoursLeft = $now->diffInMinutes($startOfDay->addDay(), absolute: true) / 60;

        $forecasts = FillForecast::all();
        $zoneBins = Bin::with('zone:id,name')
            ->when($user->zone_id, fn ($q, $zone) => $q->where('zone_id', $zone))
            ->when($type, fn ($q, $type) => $q->where('waste_type', $type))
            ->get();

        // A bin emptied today is done, even if a stale reading still says it is full.
        $emptiedToday = BinCollection::with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])
            ->whereIn('bin_id', $zoneBins->modelKeys())
            ->where('collected_at', '>=', $startOfDay->utc())
            ->latest('collected_at')
            ->get();
        $done = $emptiedToday->pluck('bin_id')->flip();

        $due = RouteController::due(
            $zoneBins->reject(fn (Bin $bin) => $done->has($bin->id)),
            (int) Settings::get('route_fill_threshold'),
            $hoursLeft,
            $forecasts,
        );

        return Inertia::render('Today', [
            'zone' => $user->zone?->only('id', 'name'),
            'type' => $type,
            'wasteTypes' => Bin::WASTE_TYPES,
            'threshold' => (int) Settings::get('route_fill_threshold'),
            'emptied' => $emptiedToday->map(fn (BinCollection $collection) => CollectionController::present($collection))->all(),
            ...RouteController::round($planner, $due, RouteController::depot(), true, $forecasts),
        ]);
    }
}
