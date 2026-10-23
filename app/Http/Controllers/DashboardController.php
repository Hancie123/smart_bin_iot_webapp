<?php

namespace App\Http\Controllers;

use App\Support\SensorAnalytics;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /**
     * Overview: headline figures plus a summary of activity and temperature.
     */
    public function __invoke(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Dashboard', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
            'environment' => $analytics->environment(),
            'lastMotion' => $analytics->lastMotion(),
            'latestEnvironment' => $analytics->latestEnvironment(),
            'sensors' => $analytics->sensors(),
        ]);
    }
}
