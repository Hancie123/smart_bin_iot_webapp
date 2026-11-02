<?php

namespace App\Http\Controllers;

use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\Incident;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class IncidentController extends Controller
{
    protected const STATUSES = ['open', 'resolved', 'all'];

    /**
     * SOS calls and incidents drivers reported from the road, open ones first.
     */
    public function index(Request $request): Response
    {
        $status = in_array($request->query('status'), self::STATUSES, true) ? $request->query('status') : 'open';

        $incidents = Incident::with(['user:id,name,phone', 'truck:id,name,plate', 'resolvedBy:id,name'])
            ->when($status === 'open', fn ($q) => $q->open())
            ->when($status === 'resolved', fn ($q) => $q->whereNotNull('resolved_at'))
            ->latest()
            ->paginate(20)
            ->withQueryString()
            ->through(fn (Incident $incident) => [
                'id' => $incident->id,
                'kind' => $incident->kind,
                'label' => $incident->label(),
                'urgent' => in_array($incident->kind, Incident::URGENT, true),
                'note' => $incident->note,
                'driver' => $incident->user?->only('id', 'name', 'phone'),
                'truck' => $incident->truck ? "{$incident->truck->name} · {$incident->truck->plate}" : null,
                'latitude' => $incident->latitude,
                'longitude' => $incident->longitude,
                'accuracyM' => $incident->accuracy_m,
                'createdAt' => $incident->created_at->toIso8601ZuluString(),
                'resolvedAt' => $incident->resolved_at?->toIso8601ZuluString(),
                'resolvedBy' => $incident->resolvedBy?->name,
            ]);

        return Inertia::render('Incidents', [
            'incidents' => $incidents,
            'filters' => ['status' => $status],
            'counts' => ['open' => Incident::open()->count()],
        ]);
    }

    /**
     * Close an incident, and the alert it raised.
     */
    public function resolve(Request $request, Incident $incident): RedirectResponse
    {
        if (! $incident->resolved_at) {
            DB::transaction(function () use ($request, $incident) {
                self::close($incident, $request->user()->id);
                Alert::open()->where('dedupe_key', "incident:{$incident->id}")->get()->each(fn (Alert $alert) => $alert->forceFill([
                    'acknowledged_at' => $alert->acknowledged_at ?? now(),
                    'acknowledged_by' => $alert->acknowledged_by ?? $request->user()->id,
                    'resolved_at' => now(),
                    'resolved_by' => $request->user()->id,
                    'condition_cleared_at' => now(),
                ])->save());
                Audit::log('incident.resolved', "Resolved {$incident->label()} #{$incident->id}", ['incident_id' => $incident->id]);
            });
            rescue(function () {
                broadcast(new AlertsChanged);
            }, report: false);
        }

        return back()->with('success', 'Incident resolved.');
    }

    /**
     * Mark the incident resolved; also used when its alert is resolved from the alerts page.
     */
    public static function close(Incident $incident, int $userId): void
    {
        $incident->forceFill(['resolved_at' => now(), 'resolved_by' => $userId])->save();
    }
}
