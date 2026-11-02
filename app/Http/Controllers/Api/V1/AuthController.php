<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\DriverResource;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * How long a driver app stays signed in without signing in again.
     */
    public const TOKEN_DAYS = 30;

    /**
     * Exchange a driver's email and password for an API token for this device. Signing in
     * again on the same device replaces its old token.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['required', 'string', 'max:100'],
        ]);

        // Emails are matched without regard to case: Postgres compares text case-sensitively, and
        // an admin may have typed "Ram@Example.com" for a driver who signs in as "ram@example.com".
        $user = User::whereRaw('lower(email) = ?', [Str::lower(trim($credentials['email']))])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            Audit::log('auth.failed', "Failed driver app sign-in for {$credentials['email']}", ['email' => $credentials['email']]);

            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        if (! $user->isDriver()) {
            throw ValidationException::withMessages(['email' => 'Only driver accounts can use the driver app.']);
        }

        $token = DB::transaction(function () use ($user, $credentials) {
            $user->tokens()->where('name', $credentials['device_name'])->delete();
            $token = $user->createToken($credentials['device_name'], ['driver'], now()->addDays(self::TOKEN_DAYS));
            Audit::log('auth.login', "Signed in to the driver app on {$credentials['device_name']}", [], $user->id);

            return $token;
        });

        return response()->json([
            'token' => $token->plainTextToken,
            'expires_at' => $token->accessToken->expires_at?->toIso8601ZuluString(),
            'driver' => new DriverResource($user->load(['zone', 'truck', 'activeShift'])),
        ]);
    }

    /**
     * Sign this device out by revoking the token it used.
     */
    public function logout(Request $request): JsonResponse
    {
        DB::transaction(function () use ($request) {
            $request->user()->currentAccessToken()->delete();
            Audit::log('auth.logout', 'Signed out of the driver app');
        });

        return response()->json(['message' => 'Signed out.']);
    }

    public function me(Request $request): DriverResource
    {
        return new DriverResource($request->user()->load(['zone', 'truck', 'activeShift' => fn ($q) => $q->withCount('collections')]));
    }
}
