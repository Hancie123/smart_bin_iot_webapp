<?php

namespace App\Http\Controllers;

use App\Models\Shift;
use App\Models\Truck;
use App\Models\TruckPosition;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TruckController extends Controller
{
    /**
     * Points of each running shift's track drawn on the fleet map.
     */
    protected const TRAIL_POINTS = 300;

    /**
     * The fleet: every truck, who drives it, and a live map of the ones on shift.
     */
    public function index(): Response
    {
        $trucks = Truck::with(['driver:id,name', 'activeShift'])->withCount('shifts')->orderBy('name')->get();

        return Inertia::render('Trucks', [
            'generatedAt' => now()->toIso8601ZuluString(),
            'trucks' => $trucks->map(fn (Truck $truck) => [
                ...$truck->present(),
                'shiftsCount' => $truck->shifts_count,
                'shiftStartedAt' => $truck->activeShift?->started_at->toIso8601ZuluString(),
                'shiftDistanceMetres' => $truck->activeShift?->distance_metres,
            ]),
            'trails' => $this->trails($trucks->pluck('activeShift')->filter()),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        $truck = DB::transaction(function () use ($data) {
            $truck = Truck::create($data);
            Audit::log('truck.created', "Added truck {$truck->name} ({$truck->plate})", ['truck_id' => $truck->id]);

            return $truck;
        });

        return back()->with('success', "{$truck->name} added. Assign it to a driver to put it on the road.");
    }

    public function update(Request $request, Truck $truck): RedirectResponse
    {
        $truck->fill($this->validated($request, $truck));

        DB::transaction(function () use ($truck) {
            $changes = array_keys($truck->getDirty());
            $truck->save();
            Audit::log('truck.updated', "Updated truck {$truck->name} ({$truck->plate})", ['truck_id' => $truck->id, 'changed' => $changes]);
        });

        return back()->with('success', "{$truck->name} saved.");
    }

    public function destroy(Truck $truck): RedirectResponse
    {
        if ($truck->activeShift()->exists()) {
            return back()->withErrors(['truck' => "{$truck->name} is out on a shift. End the shift first."]);
        }

        DB::transaction(function () use ($truck) {
            $truck->delete();
            Audit::log('truck.deleted', "Deleted truck {$truck->name} ({$truck->plate})", ['truck_id' => $truck->id]);
        });

        return back()->with('success', "{$truck->name} deleted.");
    }

    /**
     * The latest stretch of each running shift's GPS track, oldest first, from accurate fixes.
     *
     * @param  Collection<int, Shift>  $shifts
     * @return array<int, list<array{0: float, 1: float}>>
     */
    protected function trails(Collection $shifts): array
    {
        return $shifts->mapWithKeys(fn (Shift $shift) => [
            $shift->truck_id => TruckPosition::where('shift_id', $shift->id)
                ->where('accuracy_m', '<=', Shift::MAX_ACCURACY_METRES)
                ->latest('time')
                ->limit(self::TRAIL_POINTS)
                ->get(['latitude', 'longitude'])
                ->reverse()
                ->map(fn (TruckPosition $point) => [$point->latitude, $point->longitude])
                ->values()
                ->all(),
        ])->all();
    }

    /**
     * @return array<string, mixed>
     */
    protected function validated(Request $request, ?Truck $truck = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'plate' => ['required', 'string', 'max:20', Rule::unique('trucks', 'plate')->ignore($truck)],
            'active' => ['boolean'],
        ]);
    }
}
