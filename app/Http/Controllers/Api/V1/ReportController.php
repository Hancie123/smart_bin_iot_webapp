<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Bin;
use App\Models\BinReport;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Throwable;

class ReportController extends Controller
{
    /**
     * The problems the driver reported, newest first, with whether an admin resolved them.
     */
    public function index(Request $request): JsonResponse
    {
        $reports = BinReport::with('bin:id,name,code')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(HistoryController::PER_PAGE);

        return HistoryController::page($reports, array_map(fn (BinReport $report) => [
            ...Arr::except($report->present(), 'photoUrl'),
            // The photo route is for signed-in admins; the app only needs to know there is one.
            'hasPhoto' => $report->photo_path !== null,
            'bin' => $report->bin?->only('id', 'name', 'code'),
        ], $reports->items()));
    }

    /**
     * A driver reports a problem at a bin, with a photo from the phone's camera. It shows as an
     * open alert for admins until resolved.
     */
    public function store(Request $request, Bin $bin): JsonResponse
    {
        $zone = $request->user()->zone_id;
        abort_if($zone !== null && $bin->zone_id !== $zone, 403, 'This bin is not in your zone.');

        $data = $request->validate([
            'kind' => ['required', Rule::in(BinReport::KINDS)],
            'note' => ['nullable', 'string', 'max:1000'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,heic,webp', 'max:8192'],
        ]);

        $driver = $request->user();
        $photo = $request->file('photo')?->store("bin-reports/{$bin->id}", BinReport::DISK);

        // The photo is saved before the report row; if the row cannot be saved, remove the photo
        // again so no orphaned file is left on disk.
        try {
            $report = DB::transaction(function () use ($bin, $driver, $data, $photo) {
                $report = BinReport::create([
                    'bin_id' => $bin->id,
                    'user_id' => $driver->id,
                    'shift_id' => $driver->activeShift()->value('id'),
                    'kind' => $data['kind'],
                    'note' => $data['note'] ?? null,
                    'photo_path' => $photo,
                ]);
                Audit::log('bin.reported', "Reported {$bin->name} ({$bin->code}) as {$report->kind}", ['bin_id' => $bin->id, 'report_id' => $report->id]);

                return $report;
            });
        } catch (Throwable $e) {
            if ($photo) {
                Storage::disk(BinReport::DISK)->delete($photo);
            }

            throw $e;
        }

        return response()->json(['report' => $report->present()], 201);
    }
}
