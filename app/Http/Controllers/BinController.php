<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Support\Audit;
use App\Support\TimeRange;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BinController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Bins', [
            'generatedAt' => now()->toIso8601ZuluString(),
            'bins' => Bin::orderBy('name')->get()->map(fn (Bin $bin) => self::present($bin)),
        ]);
    }

    /**
     * One bin with its fill, temperature and gas history over the selected range.
     */
    public function show(Bin $bin, TimeRange $window): Response
    {
        $rows = DB::select(<<<'SQL'
            SELECT date_bin(?::interval, time, TIMESTAMPTZ '2000-01-01') AS t,
                   avg(fill_percent) AS fill_percent,
                   avg(temperature) AS temperature,
                   avg(gas_ppm) AS gas_ppm
            FROM bin_readings
            WHERE bin_id = ? AND time >= ?
            GROUP BY 1
            ORDER BY 1
            SQL, [$window->interval(), $bin->id, $window->since]);

        return Inertia::render('Bins/Show', [
            ...$window->window(),
            'bin' => self::present($bin),
            'history' => array_map(fn ($row) => [
                't' => CarbonImmutable::parse($row->t)->toIso8601ZuluString(),
                'fill' => $row->fill_percent === null ? null : (int) round((float) $row->fill_percent),
                'temperature' => $row->temperature === null ? null : round((float) $row->temperature, 1),
                'gas' => $row->gas_ppm === null ? null : round((float) $row->gas_ppm),
            ], $rows),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $bin = Bin::create($this->validated($request));
        Audit::log('bin.created', "Added bin {$bin->name} ({$bin->code})", ['bin_id' => $bin->id]);

        return back()->with('success', "{$bin->name} added. Its device should publish to smart_bin/bin/{$bin->code}.");
    }

    public function update(Request $request, Bin $bin): RedirectResponse
    {
        $data = $this->validated($request, $bin);
        $bin->fill($data);

        // A new depth changes what the last distance reading means.
        if ($bin->isDirty('depth_cm') && $bin->distance_cm !== null) {
            $bin->fill_percent = Bin::fillFromDistance($bin->distance_cm, $bin->depth_cm);
        }

        $changes = array_keys($bin->getDirty());
        $bin->save();
        Audit::log('bin.updated', "Updated bin {$bin->name} ({$bin->code})", ['bin_id' => $bin->id, 'changed' => $changes]);

        return back()->with('success', "{$bin->name} saved.");
    }

    public function destroy(Bin $bin): RedirectResponse
    {
        $bin->delete();
        Audit::log('bin.deleted', "Deleted bin {$bin->name} ({$bin->code}) and its readings", ['bin_id' => $bin->id]);

        return to_route('bins.index')->with('success', "{$bin->name} and its readings were deleted.");
    }

    /**
     * Shape a bin for the browser, with its fill and odour levels worked out server-side so
     * every page and alert agrees on them.
     *
     * @return array<string, mixed>
     */
    public static function present(Bin $bin): array
    {
        return [
            'id' => $bin->id,
            'code' => $bin->code,
            'name' => $bin->name,
            'address' => $bin->address,
            'depthCm' => $bin->depth_cm,
            'latitude' => $bin->latitude,
            'longitude' => $bin->longitude,
            'distanceCm' => $bin->distance_cm,
            'fillPercent' => $bin->fill_percent,
            'fillLevel' => Bin::fillLevel($bin->fill_percent),
            'temperature' => $bin->temperature,
            'gasPpm' => $bin->gas_ppm,
            'odourLevel' => Bin::odourLevel($bin->gas_ppm, $bin->temperature),
            'lastSeenAt' => $bin->last_seen_at?->toIso8601ZuluString(),
            'online' => $bin->isOnline(),
        ];
    }

    /**
     * Location is normally set by the bin's GPS; it can be entered by hand for bins without one.
     *
     * @return array<string, mixed>
     */
    protected function validated(Request $request, ?Bin $bin = null): array
    {
        return $request->validate([
            'code' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/', Rule::unique('bins', 'code')->ignore($bin)],
            'name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
            'depth_cm' => ['required', 'integer', 'between:10,500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
        ], [
            'code.regex' => 'Use letters, numbers, dashes and underscores only; it becomes part of the MQTT topic.',
        ]);
    }
}
