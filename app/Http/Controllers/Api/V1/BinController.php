<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\BinController as WebBinController;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\StopResource;
use App\Models\Bin;
use App\Support\FillForecast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BinController extends Controller
{
    /**
     * Every bin in the driver's zone, fullest first, optionally filtered by fill level or a
     * search on name, code or address.
     */
    public function index(Request $request): JsonResponse
    {
        $input = $request->validate([
            'fill_level' => ['nullable', Rule::in([Bin::FILL_FULL, Bin::FILL_NEARLY_FULL, Bin::FILL_OK])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $forecasts = FillForecast::all();
        $bins = Bin::with('zone:id,name')
            ->when($request->user()->zone_id, fn ($q, $zone) => $q->where('zone_id', $zone))
            ->when($input['search'] ?? null, function ($q, $search) {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(fn ($q) => $q->whereRaw('lower(name) like ?', [$like])
                    ->orWhereRaw('lower(code) like ?', [$like])
                    ->orWhereRaw('lower(address) like ?', [$like]));
            })
            ->orderByRaw('fill_percent is null')
            ->orderByDesc('fill_percent')
            ->orderBy('name')
            ->get()
            ->when($input['fill_level'] ?? null, fn ($bins, $level) => $bins->filter(fn (Bin $bin) => Bin::fillLevel($bin->fill_percent) === $level))
            ->map(fn (Bin $bin) => WebBinController::present($bin, $forecasts))
            ->values();

        return response()->json([
            'data' => StopResource::collection($bins->all())->resolve($request),
        ]);
    }
}
