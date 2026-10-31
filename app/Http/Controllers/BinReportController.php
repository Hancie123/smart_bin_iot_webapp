<?php

namespace App\Http\Controllers;

use App\Models\BinReport;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BinReportController extends Controller
{
    /**
     * The photo a driver attached, for signed-in users only.
     */
    public function photo(BinReport $report): StreamedResponse
    {
        abort_unless($report->photo_path && Storage::disk(BinReport::DISK)->exists($report->photo_path), 404);

        return Storage::disk(BinReport::DISK)->response($report->photo_path, headers: ['Cache-Control' => 'private, max-age=86400']);
    }

    /**
     * The problem was dealt with; its alert resolves on the next check.
     */
    public function resolve(Request $request, BinReport $report): RedirectResponse
    {
        if (! $report->resolved_at) {
            DB::transaction(function () use ($request, $report) {
                $report->forceFill(['resolved_at' => now(), 'resolved_by' => $request->user()->id])->save();
                Audit::log('bin.report_resolved', "Resolved the {$report->kind} report for {$report->bin->name}", ['report_id' => $report->id]);
            });
        }

        return back()->with('success', 'Report resolved.');
    }
}
