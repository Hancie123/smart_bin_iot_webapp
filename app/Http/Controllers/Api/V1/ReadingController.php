<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Bin;
use App\Support\BinIngest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReadingController extends Controller
{
    /**
     * One reading from a smart bin over HTTPS, for devices that cannot hold an MQTT connection.
     * The device sends its own token as `Authorization: Bearer <token>` (issued with
     * `php artisan smart_bin:device-token <code>`) and the same JSON it would publish to
     * smart_bin/bin/<code>.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $bin = Bin::forDeviceToken((string) $request->bearerToken());

        if ($bin === null) {
            return response()->json(['message' => 'Unknown device token.'], 401);
        }

        try {
            $reading = BinIngest::record($bin, $request->json()->all());
        } catch (\UnexpectedValueException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'code' => $bin->code,
            'fill_percent' => $bin->fill_percent,
            'stored' => $reading,
        ], 201);
    }
}
