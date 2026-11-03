<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Support\RejectedDevices;
use App\Support\Settings;
use App\Support\UnknownDevices;
use Carbon\CarbonImmutable;
use Inertia\Inertia;
use Inertia\Response;

class DeviceController extends Controller
{
    /**
     * Every bin's device and whether it is in touch: online when it sent a reading or checked
     * in within the bin offline window, offline after that, never when it has not connected.
     * Devices waiting to be added and rejected connections are listed too.
     */
    public function index(): Response
    {
        $now = CarbonImmutable::now();

        $devices = Bin::orderBy('name')->get()->map(fn (Bin $bin) => [
            'binId' => $bin->id,
            'binCode' => $bin->code,
            'binName' => $bin->name,
            'status' => $bin->device_seen_at === null ? 'never' : ($bin->deviceIsOnline($now) ? 'online' : 'offline'),
            'hasToken' => $bin->device_token !== null,
            'name' => $bin->device_name,
            'model' => $bin->device_model,
            'version' => $bin->device_version,
            'sensors' => $bin->device_sensors,
            'transport' => $bin->device_transport,
            'ip' => $bin->device_ip,
            'seenAt' => $bin->device_seen_at?->toIso8601ZuluString(),
            'lastReadingAt' => $bin->last_seen_at?->toIso8601ZuluString(),
        ]);

        return Inertia::render('Devices', [
            'generatedAt' => $now->toIso8601ZuluString(),
            'offlineMinutes' => (int) Settings::get('bin_offline_minutes'),
            'devices' => $devices,
            'pendingDevices' => UnknownDevices::all(),
            'rejectedDevices' => RejectedDevices::all(),
        ]);
    }
}
