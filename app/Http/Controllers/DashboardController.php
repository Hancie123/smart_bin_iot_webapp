<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Support\SensorAnalytics;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /**
     * Overview: headline figures, live room presence, open alerts, and activity and temperature.
     */
    public function __invoke(SensorAnalytics $analytics): Response
    {
        return Inertia::render('Dashboard', [
            ...$analytics->window(),
            'activations' => $analytics->activations(),
            'previousTotal' => $analytics->previousActivationTotal(),
            'environment' => $analytics->environment(),
            'lastMotion' => $analytics->lastMotion(),
            'latestEnvironment' => $analytics->latestEnvironment(),
            'sensors' => $analytics->sensors(),
            'rooms' => $analytics->roomStates(),
            'openAlerts' => Alert::open()
                ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END")
                ->latest('triggered_at')
                ->limit(4)
                ->get()
                ->map(fn (Alert $alert) => AlertController::present($alert)),
        ]);
    }
}
