<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReport;
use App\Models\Device;
use App\Models\Zone;
use App\Support\Audit;
use App\Support\DriverPush;
use App\Support\FillForecast;
use App\Support\RejectedDevices;
use App\Support\Sql;
use App\Support\TimeRange;
use App\Support\UnknownDevices;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BinController extends Controller
{
    public function index(Request $request): Response
    {
        $forecasts = FillForecast::all();

        return Inertia::render('Bins', [
            'generatedAt' => now()->toIso8601ZuluString(),
            'bins' => Bin::with(['zone:id,name', 'device'])->orderBy('name')->get()->map(fn (Bin $bin) => [...self::present($bin, $forecasts), ...self::deviceFields($bin)]),
            'zones' => ZoneController::options(),
            'devices' => $request->user()->isAdmin() ? DeviceController::options() : [],
            'weekAverages' => FillForecast::weekAverages(),
            // Devices reporting under a code no bin has, for an admin to add.
            'pendingDevices' => $request->user()->isAdmin() ? UnknownDevices::all() : [],
            // HTTPS requests turned away for a bad token, so a wrongly flashed sensor is easy to find.
            'rejectedDevices' => $request->user()->isAdmin() ? RejectedDevices::all() : [],
        ]);
    }

    /**
     * One bin with its fill, temperature and gas history over the selected range, and its
     * recent collections.
     */
    public function show(Request $request, Bin $bin, TimeRange $window): Response
    {
        $epoch = Sql::epoch('time');
        $rows = DB::select(<<<SQL
            SELECT {$epoch} - {$epoch} % ? AS t,
                   avg(fill_percent) AS fill_percent,
                   avg(temperature) AS temperature,
                   avg(gas_ppm) AS gas_ppm
            FROM bin_readings
            WHERE bin_id = ? AND time >= ?
            GROUP BY 1
            ORDER BY 1
            SQL, [$window->intervalSeconds(), $bin->id, $window->since]);

        $bin->load(['zone:id,name', 'device']);

        return Inertia::render('Bins/Show', [
            ...$window->window(),
            'bin' => [...self::present($bin, FillForecast::all()), ...self::deviceFields($bin)],
            'sensors' => $bin->sensorStatuses(),
            'zones' => ZoneController::options(),
            'devices' => $request->user()->isAdmin() ? DeviceController::options() : [],
            'history' => array_map(fn ($row) => [
                't' => CarbonImmutable::createFromTimestampUTC((int) $row->t)->toIso8601ZuluString(),
                'fill' => $row->fill_percent === null ? null : (int) round((float) $row->fill_percent),
                'temperature' => $row->temperature === null ? null : round((float) $row->temperature, 1),
                'gas' => $row->gas_ppm === null ? null : round((float) $row->gas_ppm),
            ], $rows),
            'reports' => $bin->reports()->with('user:id,name')->latest()->limit(10)->get()->map(fn (BinReport $report) => $report->present()),
            'collections' => $bin->collections()
                ->with('user:id,name')
                ->latest('collected_at')
                ->limit(10)
                ->get()
                ->map(fn (BinCollection $collection) => CollectionController::present($collection)),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        $deviceId = Arr::pull($data, 'device_id');
        $deviceId = $deviceId === null ? null : (int) $deviceId;

        $bin = DB::transaction(function () use ($data, $deviceId) {
            $bin = Bin::create([...$data, 'home_latitude' => $data['latitude'] ?? null, 'home_longitude' => $data['longitude'] ?? null]);
            Audit::log('bin.created', "Added bin {$bin->name} ({$bin->code})", ['bin_id' => $bin->id]);

            if ($deviceId !== null) {
                DeviceController::assign(Device::findOrFail($deviceId), $bin);
            }

            return $bin;
        });
        UnknownDevices::forget($bin->code);

        return back()->with('success', $deviceId !== null
            ? "{$bin->name} added. Its device sends readings here from its next message."
            : "{$bin->name} added. Assign a device to it, or issue a token for one on its page.");
    }

    /**
     * Replace the bin's HTTPS device token, e.g. for a new or lost sensor. The old token stops
     * working at once.
     */
    public function regenerateToken(Bin $bin): RedirectResponse
    {
        $token = DB::transaction(function () use ($bin) {
            Audit::log('bin.token_regenerated', "Issued a new device token for {$bin->name} ({$bin->code})", ['bin_id' => $bin->id]);

            return ($bin->device ?? $bin->device()->create())->issueToken();
        });

        return back()
            ->with('success', "New device token for {$bin->name}. The old one no longer works.")
            ->with('deviceToken', self::tokenFlash($bin, $token));
    }

    /**
     * The token is shown once, right after it is issued; only its hash is stored.
     *
     * @return array{binName: string, code: string, token: string, url: string}
     */
    protected static function tokenFlash(Bin $bin, string $token): array
    {
        return ['binName' => $bin->name, 'code' => $bin->code, 'token' => $token, 'url' => route('api.v1.device.readings')];
    }

    public function update(Request $request, Bin $bin): RedirectResponse
    {
        $data = $this->validated($request, $bin);
        $changesDevice = array_key_exists('device_id', $data);
        $deviceId = Arr::pull($data, 'device_id');
        $deviceId = $deviceId === null ? null : (int) $deviceId;
        $bin->fill($data);

        // A new depth changes what the last distance reading means.
        if ($bin->isDirty('depth_cm') && $bin->distance_cm !== null) {
            $bin->fill_percent = Bin::fillFromDistance($bin->distance_cm, $bin->depth_cm);
        }

        // A location typed by hand is where the bin belongs.
        if ($bin->isDirty(['latitude', 'longitude'])) {
            $bin->home_latitude = $bin->latitude;
            $bin->home_longitude = $bin->longitude;
        }

        $changes = array_keys($bin->getDirty());
        $zoneBefore = $bin->getOriginal('zone_id');

        DB::transaction(function () use ($bin, $changes, $changesDevice, $deviceId) {
            $bin->save();
            Audit::log('bin.updated', "Updated bin {$bin->name} ({$bin->code})", ['bin_id' => $bin->id, 'changed' => $changes]);

            // Choosing a device moves it here; choosing none frees the bin's current device.
            if ($changesDevice && $deviceId !== $bin->device?->id) {
                $deviceId === null
                    ? DeviceController::unassign($bin->device)
                    : DeviceController::assign(Device::findOrFail($deviceId), $bin);
            }
        });

        // A bin that moved zone or position changes the rounds of the drivers who collect it.
        if (array_intersect($changes, ['zone_id', 'latitude', 'longitude'])) {
            DriverPush::roundChanged(DriverPush::driversFor($bin->zone_id)->merge(DriverPush::driversFor($zoneBefore))->unique('id'), "{$bin->name} was updated. Refresh your route.");
        }

        return back()->with('success', "{$bin->name} saved.");
    }

    /**
     * Accept the bin's current GPS position as its new home, after it was moved on purpose.
     */
    public function rehome(Bin $bin): RedirectResponse
    {
        if ($bin->latitude === null) {
            return back()->withErrors(['bin' => "{$bin->name} has no GPS position yet."]);
        }

        DB::transaction(function () use ($bin) {
            $bin->forceFill(['home_latitude' => $bin->latitude, 'home_longitude' => $bin->longitude])->save();
            Audit::log('bin.rehomed', "Set the home position of {$bin->name} to where it is now", ['bin_id' => $bin->id]);
        });

        return back()->with('success', "{$bin->name} now belongs at its current position.");
    }

    public function destroy(Bin $bin): RedirectResponse
    {
        DB::transaction(function () use ($bin) {
            $bin->delete();
            Audit::log('bin.deleted', "Deleted bin {$bin->name} ({$bin->code}) and its readings", ['bin_id' => $bin->id]);
        });

        return to_route('bins.index')->with('success', "{$bin->name} and its readings were deleted.");
    }

    /**
     * Shape a bin for the browser, with its fill, odour and health worked out server-side so
     * every page and alert agrees on them. Load the zone first to avoid a query per bin.
     *
     * @param  array<int, array{ratePerHour: ?float, hoursToFull: ?float, fullAt: ?string}>  $forecasts
     * @return array<string, mixed>
     */
    public static function present(Bin $bin, array $forecasts = []): array
    {
        $odour = $bin->currentOdour();
        $forecast = $forecasts[$bin->id] ?? null;

        return [
            'id' => $bin->id,
            'code' => $bin->code,
            'name' => $bin->name,
            'wasteType' => $bin->waste_type,
            'zoneId' => $bin->zone_id,
            'zoneName' => $bin->zone?->name,
            'address' => $bin->address,
            'depthCm' => $bin->depth_cm,
            'latitude' => $bin->latitude,
            'longitude' => $bin->longitude,
            'distanceCm' => $bin->distance_cm,
            'fillPercent' => $bin->fill_percent,
            'fillLevel' => Bin::fillLevel($bin->fill_percent),
            'fillRate' => $forecast['ratePerHour'] ?? null,
            'hoursToFull' => $forecast['hoursToFull'] ?? null,
            'fullAt' => $forecast['fullAt'] ?? null,
            'temperature' => $bin->temperature,
            'gasPpm' => $bin->gas_ppm,
            'odourLevel' => $odour['level'],
            'odourScore' => $odour['score'],
            'battery' => $bin->battery,
            'lowBattery' => $bin->hasLowBattery(),
            'rssi' => $bin->rssi,
            'signalLevel' => Bin::signalLevel($bin->rssi),
            'tilted' => $bin->tilted,
            'metresFromHome' => $bin->metresFromHome(),
            'moved' => $bin->hasMoved(),
            'lastSeenAt' => $bin->last_seen_at?->toIso8601ZuluString(),
            'lastEmptiedAt' => $bin->last_emptied_at?->toIso8601ZuluString(),
            'online' => $bin->isOnline(),
        ];
    }

    /**
     * The bin's device for the admin Bins pages; kept out of present(), which the driver app
     * and route pages share. Load the device first to avoid a query per bin.
     *
     * @return array{device: array<string, mixed>|null, hasDeviceToken: bool}
     */
    protected static function deviceFields(Bin $bin): array
    {
        return [
            'device' => $bin->device?->present(),
            'hasDeviceToken' => $bin->device?->token !== null,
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
            'code' => ['required', 'string', 'max:64', 'regex:'.Bin::CODE_PATTERN, Rule::unique('bins', 'code')->ignore($bin)],
            'name' => ['required', 'string', 'max:255'],
            'waste_type' => ['sometimes', 'required', Rule::in(Bin::WASTE_TYPES)],
            'zone_id' => ['nullable', 'integer', Rule::exists(Zone::class, 'id')],
            'address' => ['nullable', 'string', 'max:255'],
            'depth_cm' => ['required', 'integer', 'between:10,500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'device_id' => ['sometimes', 'nullable', 'integer', Rule::exists(Device::class, 'id')],
        ], [
            'code.regex' => 'Use letters, numbers, dashes and underscores only; it becomes part of the MQTT topic.',
        ]);
    }
}
