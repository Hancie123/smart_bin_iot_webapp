<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\DriverResource;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password;

class ProfileController extends Controller
{
    /**
     * The driver updates their own contact phone. Name, email, zone and truck stay with admins.
     */
    public function update(Request $request): DriverResource
    {
        $data = $request->validate([
            'phone' => ['nullable', 'string', 'max:30'],
        ]);

        $driver = $request->user();

        DB::transaction(function () use ($driver, $data) {
            $driver->update(['phone' => $data['phone'] ?? null]);
            Audit::log('profile.updated', 'Updated their phone number from the driver app');
        });

        return new DriverResource($driver->load(['zone', 'truck', 'activeShift' => fn ($q) => $q->withCount('collections')]));
    }

    /**
     * Change password. Other devices stay signed in; this one keeps its token.
     */
    public function password(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'current_password:sanctum'],
            'password' => ['required', 'string', 'confirmed', Password::defaults(), 'different:current_password'],
        ]);

        DB::transaction(function () use ($request, $data) {
            $request->user()->update(['password' => $data['password']]);
            Audit::log('profile.password', 'Changed their password from the driver app');
        });

        return response()->json(['message' => 'Password changed.']);
    }
}
