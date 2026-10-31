<?php

namespace App\Http\Controllers;

use App\Models\Room;
use App\Support\ActivityInsights;
use App\Support\SensorAnalytics;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function activity(SensorAnalytics $analytics, ActivityInsights $insights): Response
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
