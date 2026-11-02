<?php

namespace App\Http\Controllers;

use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\BinReport;
use App\Models\Incident;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class AlertController extends Controller
{
    protected const STATUSES = ['open', 'attention', 'resolved', 'all'];

    public function index(Request $request): Response
    {
        $status = in_array($request->query('status'), self::STATUSES, true) ? $request->query('status') : 'open';
        $severity = in_array($request->query('severity'), Alert::SEVERITIES, true) ? $request->query('severity') : null;
        $zone = $request->integer('zone') ?: null;

        $alerts = Alert::with(['acknowledgedBy:id,name', 'resolvedBy:id,name'])
            ->when($status === 'open', fn ($q) => $q->open())
            ->when($status === 'attention', fn ($q) => $q->needsAttention())
            ->when($status === 'resolved', fn ($q) => $q->whereNotNull('resolved_at'))
            ->when($severity, fn ($q) => $q->where('severity', $severity))
            ->when($zone, fn ($q) => $q->whereHas('bin', fn ($bins) => $bins->where('zone_id', $zone)))
            ->latest('triggered_at')
            ->paginate(20)
            ->withQueryString()
            ->through(fn (Alert $alert) => self::present($alert));

        return Inertia::render('Alerts', [
            'alerts' => $alerts,
            'filters' => ['status' => $status, 'severity' => $severity, 'zone' => $zone],
            'zones' => ZoneController::options(),
            'counts' => [
                'open' => Alert::open()->count(),
                'attention' => Alert::needsAttention()->count(),
                'critical' => Alert::open()->where('severity', Alert::SEVERITY_CRITICAL)->count(),
            ],
        ]);
    }

    public function acknowledge(Request $request, Alert $alert): RedirectResponse
    {
        if (! $alert->acknowledged_at) {
            DB::transaction(function () use ($request, $alert) {
                $alert->forceFill(['acknowledged_at' => now(), 'acknowledged_by' => $request->user()->id])->save();
                Audit::log('alert.acknowledged', "Acknowledged alert \"{$alert->title}\"", ['alert_id' => $alert->id]);
            });
            $this->changed();
        }

        return back()->with('success', 'Alert acknowledged.');
    }

    public function resolve(Request $request, Alert $alert): RedirectResponse
    {
        if (! $alert->resolved_at) {
            DB::transaction(function () use ($request, $alert) {
                $alert->forceFill([
                    'acknowledged_at' => $alert->acknowledged_at ?? now(),
                    'acknowledged_by' => $alert->acknowledged_by ?? $request->user()->id,
                    'resolved_at' => now(),
                    'resolved_by' => $request->user()->id,
                ])->save();
                Audit::log('alert.resolved', "Resolved alert \"{$alert->title}\"", ['alert_id' => $alert->id]);

                // An incident or bin report is dealt with once its alert is: close it too, so it doesn't linger as open.
                if ($alert->rule === 'incident' && ($incident = Incident::open()->find($alert->data['incident_id'] ?? null))) {
                    IncidentController::close($incident, $request->user()->id);
                }
                if ($alert->rule === 'bin_report' && ($report = BinReport::open()->find($alert->data['report_id'] ?? null))) {
                    BinReportController::close($report, $request->user()->id);
                }
            });
            $this->changed();
        }

        return back()->with('success', 'Alert resolved.');
    }

    public function acknowledgeAll(Request $request): RedirectResponse
    {
        $count = DB::transaction(function () use ($request) {
            $count = Alert::needsAttention()->update(['acknowledged_at' => now(), 'acknowledged_by' => $request->user()->id]);

            if ($count) {
                Audit::log('alert.acknowledged_all', "Acknowledged {$count} alerts", ['count' => $count]);
            }

            return $count;
        });

        if ($count) {
            $this->changed();
        }

        return back()->with('success', "{$count} alerts acknowledged.");
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(Alert $alert): array
    {
        return [
            'id' => $alert->id,
            'rule' => $alert->rule,
            'binId' => $alert->bin_id,
            'severity' => $alert->severity,
            'title' => $alert->title,
            'message' => $alert->message,
            'triggeredAt' => $alert->triggered_at->toIso8601ZuluString(),
            'acknowledgedAt' => $alert->acknowledged_at?->toIso8601ZuluString(),
            'acknowledgedBy' => $alert->acknowledgedBy?->name,
            'resolvedAt' => $alert->resolved_at?->toIso8601ZuluString(),
            // A resolved alert with no resolver cleared on its own when the condition ended.
            'resolvedBy' => $alert->resolved_at ? ($alert->resolvedBy?->name ?? 'Automatically') : null,
            'notified' => $alert->notified_at !== null,
        ];
    }

    protected function changed(): void
    {
        rescue(function () {
            broadcast(new AlertsChanged)->toOthers();
        }, report: false);
    }
}
