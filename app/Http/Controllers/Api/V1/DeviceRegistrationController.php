<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Device;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceRegistrationController extends Controller
{
    /**
     * A sensor device introducing itself on first start, with the shared enrollment key as
     * `X-Enrollment-Key`. It gets its own token back, once, and waits for an admin to assign
     * it to a bin. A hardware id that is already registered is refused, so nobody holding the
     * key can take over a working device; deleting it on the Devices page lets it register again.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $key = (string) config('services.devices.enrollment_key');

        if ($key === '' || ! hash_equals($key, (string) $request->header('X-Enrollment-Key'))) {
            return response()->json(['message' => 'Device registration is closed or the enrollment key is wrong.'], 403);
        }

        $data = $request->validate([
            'uid' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9_:.-]+$/'],
            'device' => ['nullable', 'array'],
        ]);

        if (Device::where('uid', $data['uid'])->exists()) {
            return response()->json(['message' => 'This device is already registered. Delete it on the Devices page to register it again.'], 409);
        }

        $device = Device::create(['uid' => $data['uid']]);
        $device->recordContact($data['device'] ?? null, 'https', $request->ip());

        return response()->json([
            'id' => $device->id,
            'token' => $device->issueToken(),
            'message' => 'Registered. Assign this device to a bin on the Devices page.',
        ], 201);
    }
}
