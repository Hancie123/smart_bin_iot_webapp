<?php

namespace App\Http\Controllers;

use App\Events\AlertsChanged;
use App\Models\Alert;
use App\Models\BinReport;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BinReportController extends Controller
{
    protected const STATUSES = ['open', 'resolved', 'all'];

    /**
     * Every problem drivers reported at bins, newest first, with photos, filterable by state,
     * kind and zone.
     */
    public function index(Request $request): Response
    {
        $filters = [
            'status' => in_array($request->query('status'), self::STATUSES, true) ? $request->query('status') : 'open',
            'kind' => in_array($request->query('kind'), BinReport::KINDS, true) ? $request->query('kind') : null,
            'zone' => $request->integer('zone') ?: null,
        ];

        $reports = BinReport::with(['bin:id,name,code,address,zone_id', 'bin.zone:id,name', 'user:id,name', 'resolvedBy:id,name'])
            ->when($filters['status'] === 'open', fn ($q) => $q->open())
            ->when($filters['status'] === 'resolved', fn ($q) => $q->whereNotNull('resolved_at'))
            ->when($filters['kind'], fn ($q, $kind) => $q->where('kind', $kind))
            ->when($filters['zone'], fn ($q, $zone) => $q->whereHas('bin', fn ($bins) => $bins->where('zone_id', $zone)))
            ->latest()
            ->paginate(20)
            ->withQueryString()
            ->through(fn (BinReport $report) => [
                ...$report->present(),
                'bin' => $report->bin ? [...$report->bin->only('id', 'name', 'code', 'address'), 'zone' => $report->bin->zone?->name] : null,
                'resolvedBy' => $report->resolvedBy?->name,
            ]);

        return Inertia::render('BinReports', [
            'reports' => $reports,
            'filters' => $filters,
            'kinds' => BinReport::KINDS,
            'zones' => ZoneController::options(),
            'counts' => [
                'open' => BinReport::open()->count(),
                'byKind' => BinReport::open()->selectRaw('kind, count(*) AS total')->groupBy('kind')->pluck('total', 'kind'),
            ],
        ]);
    }

    /**
     * The photo a driver attached, for signed-in users only.
     */
    public function photo(BinReport $report): StreamedResponse
    {
        abort_unless($report->photo_path && Storage::disk(BinReport::DISK)->exists($report->photo_path), 404);

        return Storage::disk(BinReport::DISK)->response($report->photo_path, headers: ['Cache-Control' => 'private, max-age=86400']);
    }

    /**
     * The problem was dealt with: close the report and its alert straight away.
     */
    public function resolve(Request $request, BinReport $report): RedirectResponse
    {
        if (! $report->resolved_at) {
            DB::transaction(function () use ($request, $report) {
                self::close($report, $request->user()->id);
                Alert::open()->where('dedupe_key', "bin_report:{$report->id}")->get()->each(fn (Alert $alert) => $alert->forceFill([
                    'acknowledged_at' => $alert->acknowledged_at ?? now(),
                    'acknowledged_by' => $alert->acknowledged_by ?? $request->user()->id,
                    'resolved_at' => now(),
                    'resolved_by' => $request->user()->id,
                    'condition_cleared_at' => now(),
                ])->save());
                Audit::log('bin.report_resolved', "Resolved the {$report->kind} report for {$report->bin->name}", ['report_id' => $report->id]);
            });
            rescue(function () {
                broadcast(new AlertsChanged);
            }, report: false);
        }

        return back()->with('success', 'Report resolved.');
    }

    /**
     * Mark the report resolved; also used when its alert is resolved from the alerts page.
     */
    public static function close(BinReport $report, int $userId): void
    {
        $report->forceFill(['resolved_at' => now(), 'resolved_by' => $userId])->save();
    }
}
