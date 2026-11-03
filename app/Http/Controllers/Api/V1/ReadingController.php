<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Support\BinIngest;
use App\Support\RejectedDevices;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReadingController extends Controller
{
    /**
     * One reading from a sensor device over HTTPS. The device sends its own token as
     * `Authorization: Bearer <token>` (from self-registration, or issued on the bin's page) and
     * the same JSON it would publish to smart_bin/bin/<code>. The reading goes to whichever bin
     * the device is assigned to now; an unassigned device, or one with no values, only checks in.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $token = (string) $request->bearerToken();
        $device = Device::forToken($token);

        if ($device === null) {
            RejectedDevices::seen((string) $request->ip(), $token !== '', $request->userAgent());

            return response()->json(['message' => 'Unknown device token.'], 401);
        }

        $payload = $request->json()->all();
        $device->recordContact($payload['device'] ?? null, 'https', $request->ip());

        if ($device->bin === null) {
            return response()->json(['message' => 'Device check-in saved. It is not assigned to a bin yet, so no readings are stored.'], 202);
        }

        $reading = BinIngest::record($device->bin, $payload);

        if ($reading === []) {
            return Device::details($payload['device'] ?? null) === null
                ? response()->json(['message' => 'Payload has no distance, location, temperature, gas or device status'], 422)
                : response()->json(['code' => $device->bin->code, 'message' => 'Device check-in saved; no sensor values.'], 202);
        }

        return response()->json([
            'code' => $device->bin->code,
            'fill_percent' => $device->bin->fill_percent,
            'stored' => $reading,
        ], 201);
    }
}
