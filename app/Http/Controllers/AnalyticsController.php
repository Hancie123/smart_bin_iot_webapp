<?php

namespace App\Http\Controllers;

use App\Models\Room;
use App\Support\CareInsights;
use App\Support\SensorAnalytics;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function activity(SensorAnalytics $analytics, CareInsights $insights): Response
    {
        return Inertia::render('Activity', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
            'previousTotal' => $analytics->previousActivationTotal(),
            'lastMotionByLocation' => $analytics->lastMotionByLocation(),
            'transitions' => $insights->transitions($analytics->since, $analytics->now),
            'sensors' => $analytics->sensors(),
        ]);
    }

    public function environment(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Environment', [
            ...$analytics->window(),
            'environment' => $analytics->environment(),
            'latestEnvironment' => $analytics->latestEnvironment(),
            'sensors' => $analytics->sensors(),
        ]);
    }

    public function routine(SensorAnalytics $analytics, CareInsights $insights): Response
    {
        return Inertia::render('Routine', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
            'comparison' => $insights->routineComparison(),
        ]);
    }

    public function sleep(Request $request, CareInsights $insights): Response
    {
        $nights = in_array((int) $request->query('nights'), [7, 14, 30], true) ? (int) $request->query('nights') : 14;

        return Inertia::render('Sleep', [
            'nightCount' => $nights,
            'nights' => $insights->nights($nights),
            'hasBathroom' => Room::where('kind', 'bathroom')->has('sensors')->exists(),
        ]);
    }

    public function floorPlan(SensorAnalytics $analytics): Response
    {
        return Inertia::render('FloorPlan', [
            'generatedAt' => $analytics->now->toIso8601ZuluString(),
            'rooms' => $analytics->roomStates(),
            'unassigned' => collect($analytics->sensors())->whereNull('roomId')->values(),
        ]);
    }

    public function sensors(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Sensors', [
            'generatedAt' => $analytics->now->toIso8601ZuluString(),
            'sensors' => $analytics->sensors(),
            'rooms' => Room::orderBy('name')->get(['id', 'name']),
        ]);
    }
}
