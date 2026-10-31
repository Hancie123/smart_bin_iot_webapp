<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Models\Bin;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /**
     * Overview: every bin with its fill and odour, the bin map, and the most urgent open alerts.
     */
    public function __invoke(): Response
    {
        return Inertia::render('Dashboard', [
            'generatedAt' => now()->toIso8601ZuluString(),
            'bins' => Bin::orderBy('name')->get()->map(fn (Bin $bin) => BinController::present($bin)),
            'openAlerts' => Alert::open()
                ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END")
                ->latest('triggered_at')
                ->limit(4)
                ->get()
                ->map(fn (Alert $alert) => AlertController::present($alert)),
        ]);
    }
}
