<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\CollectionController;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\ShiftResource;
use App\Models\BinCollection;
use App\Models\Shift;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;

class HistoryController extends Controller
{
    public const PER_PAGE = 20;

    /**
     * The driver's shifts, newest first, with distance, time and bins emptied.
     */
    public function shifts(Request $request): JsonResponse
    {
        $shifts = $request->user()->shifts()
            ->with('truck:id,name,plate')
            ->withCount('collections')
            ->latest('started_at')
            ->paginate(self::PER_PAGE);

        return self::page($shifts, ShiftResource::collection($shifts->items())->resolve($request));
    }

    /**
     * One of the driver's shifts in full, for the end-of-shift summary: breaks, reports, the
     * vehicle check and the fuel and odometer log.
     */
    public function shift(Request $request, Shift $shift): ShiftResource
    {
        abort_unless($shift->user_id === $request->user()->id, 404);

        return new ShiftResource($shift->load(['truck:id,name,plate', 'breaks'])->loadCount(['collections', 'reports']));
    }

    /**
     * The bins the driver emptied, newest first.
     */
    public function collections(Request $request): JsonResponse
    {
        $collections = $request->user()->collections()
            ->with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])
            ->latest('collected_at')
            ->paginate(self::PER_PAGE);

        return self::page($collections, array_map(fn (BinCollection $collection) => CollectionController::present($collection), $collections->items()));
    }

    /**
     * A page of results in the shape every driver app list uses.
     *
     * @param  list<mixed>  $data
     */
    public static function page(LengthAwarePaginator $paginator, array $data): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }
}
