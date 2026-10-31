<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\PushToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    /**
     * Register this phone's Expo push token for the signed-in driver. A token already held by
     * another driver (a shared phone) moves to this one.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'max:255', 'regex:/^(Exponent|Expo)PushToken\[.+\]$/'],
            'platform' => ['nullable', 'string', 'in:ios,android'],
        ]);

        PushToken::updateOrCreate(['token' => $data['token']], ['user_id' => $request->user()->id, 'platform' => $data['platform'] ?? null]);

        return response()->json(['message' => 'Notifications enabled.'], 201);
    }

    /**
     * Stop notifications to this phone, e.g. when signing out.
     */
    public function destroy(Request $request): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'string', 'max:255']]);

        PushToken::where('user_id', $request->user()->id)->where('token', $data['token'])->delete();

        return response()->json(['message' => 'Notifications disabled.']);
    }
}
