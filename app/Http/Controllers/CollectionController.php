<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class CollectionController extends Controller
{
    /**
     * The collection log: every emptying, newest first, filterable by driver, zone and bin.
     */
    public function index(Request $request): Response
    {
        $filters = [
            'driver' => $request->integer('driver') ?: null,
            'zone' => $request->integer('zone') ?: null,
            'bin' => $request->integer('bin') ?: null,
        ];

        $collections = BinCollection::with(['bin:id,name,code,zone_id', 'bin.zone:id,name', 'user:id,name'])
            ->when($filters['driver'], fn ($q, $driver) => $q->where('user_id', $driver))
            ->when($filters['bin'], fn ($q, $bin) => $q->where('bin_id', $bin))
            ->when($filters['zone'], fn ($q, $zone) => $q->whereHas('bin', fn ($bins) => $bins->where('zone_id', $zone)))
            ->latest('collected_at')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (BinCollection $collection) => self::present($collection));

        return Inertia::render('Collections', [
            'collections' => $collections,
            'filters' => $filters,
            'drivers' => User::whereIn('role', [User::ROLE_DRIVER, User::ROLE_ADMIN])->orderBy('name')->get(['id', 'name']),
            'zones' => ZoneController::options(),
            'bins' => Bin::orderBy('name')->get(['id', 'name']),
            'counts' => [
                'today' => BinCollection::where('collected_at', '>=', now()->startOfDay())->count(),
                'week' => BinCollection::where('collected_at', '>=', now()->subDays(7))->count(),
                'confirmedWeek' => BinCollection::where('collected_at', '>=', now()->subDays(7))->whereNotNull('user_id')->count(),
            ],
        ]);
    }

    /**
     * A driver marks a bin emptied: the proof the work was done. A driver with a zone may only
     * mark that zone's bins; admins and drivers without a zone may mark any.
     */
    public function store(Request $request, Bin $bin): RedirectResponse
    {
        $user = $request->user();
        abort_if(! $user->isAdmin() && $user->zone_id !== null && $bin->zone_id !== $user->zone_id, 403, 'This bin is not in your zone.');

        DB::transaction(function () use ($bin, $user) {
            $collection = BinCollection::markByDriver($bin, $user);
            Audit::log('bin.emptied', "Marked {$bin->name} ({$bin->code}) emptied", ['bin_id' => $bin->id, 'collection_id' => $collection->id]);
        });

        return back()->with('success', "{$bin->name} marked emptied.");
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(BinCollection $collection): array
    {
        return [
            'id' => $collection->id,
            'collectedAt' => $collection->collected_at->toIso8601ZuluString(),
            'fillBefore' => $collection->fill_before,
            'source' => $collection->source,
            // Whether the truck was seen stopped at the bin; null when it could not be checked.
            'verified' => $collection->verified,
            'shiftId' => $collection->shift_id,
            'driver' => $collection->user?->name,
            'bin' => $collection->relationLoaded('bin') ? [
                'id' => $collection->bin->id,
                'name' => $collection->bin->name,
                'code' => $collection->bin->code,
                'zoneName' => $collection->bin->zone?->name,
            ] : null,
        ];
    }
}
