<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Support\DriverRound;
use App\Support\RoutePlanner;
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
        $round = DriverRound::for($user, $type);

        return Inertia::render('Today', [
            'zone' => $user->zone?->only('id', 'name'),
            'type' => $type,
            'wasteTypes' => Bin::WASTE_TYPES,
            'threshold' => $round['threshold'],
            'emptied' => $round['emptied']->map(fn (BinCollection $collection) => CollectionController::present($collection))->all(),
            ...RouteController::round($planner, $round['due'], RouteController::depot(), true, $round['forecasts']),
        ]);
    }
}
