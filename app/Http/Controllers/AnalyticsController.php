<?php

namespace App\Http\Controllers;

use App\Support\SensorAnalytics;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function activity(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Activity', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
            'lastMotionByLocation' => $analytics->lastMotionByLocation(),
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

    public function routine(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Routine', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
        ]);
    }

    public function sensors(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Sensors', [
            'generatedAt' => $analytics->now->toIso8601ZuluString(),
            'sensors' => $analytics->sensors(),
        ]);
    }
}
