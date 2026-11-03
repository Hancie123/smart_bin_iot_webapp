<?php

namespace App\Http\Controllers;

use App\Models\Bin;
use App\Models\BinReading;
use App\Models\Device;
use App\Support\Audit;
use App\Support\RejectedDevices;
use App\Support\Settings;
use App\Support\UnknownDevices;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class DeviceController extends Controller
{
    /**
     * Every sensor device and whether it is in touch: online when it sent a reading or checked
     * in within the bin offline window, offline after that, never when it has not connected.
     * Self-registered devices wait here, without a bin, for an admin to assign them.
     */
    public function index(Request $request): Response
    {
        $now = CarbonImmutable::now();

        return Inertia::render('Devices', [
            // One device's sensors and readings for the detail dialog, only when it is opened.
            'selected' => Inertia::optional(fn () => self::detail($request->integer('device'), $now)),
            'generatedAt' => $now->toIso8601ZuluString(),
            'offlineMinutes' => (int) Settings::get('bin_offline_minutes'),
            'devices' => Device::with('bin:id,code,name,last_seen_at')
                ->orderByRaw('bin_id is not null')
                ->orderByDesc('seen_at')
                ->get()
                ->map(fn (Device $device) => [
                    ...$device->present($now),
                    'bin' => $device->bin === null ? null : [
                        'id' => $device->bin->id,
                        'code' => $device->bin->code,
                        'name' => $device->bin->name,
                        'lastReadingAt' => $device->bin->last_seen_at?->toIso8601ZuluString(),
                    ],
                ]),
            'bins' => Bin::with('device:id,bin_id,name')->orderBy('name')->get(['id', 'code', 'name'])->map(fn (Bin $bin) => [
                'id' => $bin->id,
                'code' => $bin->code,
                'name' => $bin->name,
                'deviceName' => $bin->device?->name,
            ]),
            'binsWithoutDevice' => Bin::doesntHave('device')->count(),
            'pendingDevices' => UnknownDevices::all(),
            'rejectedDevices' => RejectedDevices::all(),
        ]);
    }

    /**
     * How many of the bin's latest readings the detail dialog charts and lists.
     */
    public const DETAIL_READINGS = 30;

    /**
     * One device with each sensor's status and latest value, and the latest readings of the bin
     * it reports for. Readings belong to the bin, so after a move they include the earlier
     * device's until new ones arrive.
     *
     * @return array<string, mixed>|null
     */
    protected static function detail(int $id, CarbonImmutable $now): ?array
    {
        $device = Device::with('bin')->find($id);

        if ($device === null) {
            return null;
        }

        $bin = $device->bin;
        $readings = $bin?->readings()->latest('time')->latest('id')->limit(self::DETAIL_READINGS)->get() ?? collect();

        return [
            ...$device->present($now),
            'uid' => $device->uid,
            'registeredAt' => $device->created_at?->toIso8601ZuluString(),
            'bin' => $bin === null ? null : ['id' => $bin->id, 'code' => $bin->code, 'name' => $bin->name, 'depthCm' => $bin->depth_cm],
            'sensors' => $bin === null ? [] : array_map(function (array $sensor) use ($bin) {
                $field = Device::SENSORS[$sensor['key']];
                $latest = $bin->readings()->whereNotNull($field)->latest('time')->latest('id')->first();

                return [
                    ...$sensor,
                    'value' => $latest?->{$field},
                    'fill' => $sensor['key'] === 'distance' ? $latest?->fill_percent : null,
                    'longitude' => $sensor['key'] === 'gps' ? $latest?->longitude : null,
                    'at' => $latest?->time->toIso8601ZuluString(),
                ];
            }, $bin->sensorStatuses()),
            'readings' => $readings->map(fn (BinReading $reading) => [
                'id' => $reading->id,
                'time' => $reading->time->toIso8601ZuluString(),
                'distance' => $reading->distance_cm,
                'fill' => $reading->fill_percent,
                'temperature' => $reading->temperature,
                'gas' => $reading->gas_ppm,
                'battery' => $reading->battery,
                'rssi' => $reading->rssi,
                'tilt' => $reading->tilted,
            ])->values(),
        ];
    }

    /**
     * Assign the device to a bin, or free it with no bin. The bin's previous device is freed.
     */
    public function assignBin(Request $request, Device $device): RedirectResponse
    {
        $data = $request->validate(['bin_id' => ['nullable', 'integer', Rule::exists(Bin::class, 'id')]]);

        DB::transaction(function () use ($device, $data) {
            $data['bin_id'] === null ? self::unassign($device) : self::assign($device, Bin::findOrFail($data['bin_id']));
        });

        $label = $device->name ?? "Device {$device->id}";

        return back()->with('success', $device->bin_id === null
            ? "{$label} is no longer assigned to a bin."
            : "{$label} now reports for {$device->bin->name}.");
    }

    /**
     * Forget a device, e.g. one that registered by mistake or is being re-registered. Its bin's
     * readings stay; the device stops being accepted at once.
     */
    public function destroy(Device $device): RedirectResponse
    {
        $label = $device->name ?? "Device {$device->id}";

        DB::transaction(function () use ($device, $label) {
            $device->delete();
            Audit::log('device.deleted', "Deleted device {$label}", ['device_id' => $device->id, 'bin_id' => $device->bin_id]);
        });

        return back()->with('success', "{$label} was deleted. It can register again with the enrollment key.");
    }

    /**
     * Move a device to a bin. Any device already in that bin is freed first, since a bin has
     * one device. Call inside a transaction.
     */
    public static function assign(Device $device, Bin $bin): void
    {
        if ($device->bin_id === $bin->id) {
            return;
        }

        $from = $device->bin;
        Device::where('bin_id', $bin->id)->whereKeyNot($device->id)->update(['bin_id' => null]);
        $device->forceFill(['bin_id' => $bin->id])->save();
        $device->setRelation('bin', $bin);

        $label = $device->name ?? "Device {$device->id}";
        Audit::log('device.assigned', $from
            ? "Moved device {$label} from {$from->name} to {$bin->name}"
            : "Assigned device {$label} to {$bin->name}", ['device_id' => $device->id, 'bin_id' => $bin->id, 'from_bin_id' => $from?->id]);
    }

    /**
     * Free a device from its bin; it keeps checking in and waits to be assigned again.
     */
    public static function unassign(?Device $device): void
    {
        if ($device === null || $device->bin_id === null) {
            return;
        }

        $from = $device->bin;
        $device->forceFill(['bin_id' => null])->save();
        $device->setRelation('bin', null);

        Audit::log('device.unassigned', 'Removed device '.($device->name ?? "Device {$device->id}")." from {$from->name}", ['device_id' => $device->id, 'bin_id' => $from->id]);
    }

    /**
     * Devices for the bin form's "Device" picker, free ones first.
     *
     * @return list<array{id: int, name: string|null, model: string|null, status: string, binId: int|null, binName: string|null}>
     */
    public static function options(): array
    {
        $now = CarbonImmutable::now();

        return Device::with('bin:id,name')->orderByRaw('bin_id is not null')->orderBy('name')->get()->map(fn (Device $device) => [
            'id' => $device->id,
            'name' => $device->name,
            'model' => $device->model,
            'status' => $device->present($now)['status'],
            'binId' => $device->bin_id,
            'binName' => $device->bin?->name,
        ])->all();
    }
}
