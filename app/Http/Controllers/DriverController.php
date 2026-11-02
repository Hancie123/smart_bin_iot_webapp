<?php

namespace App\Http\Controllers;

use App\Models\BinCollection;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Support\Audit;
use App\Support\DriverPush;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class DriverController extends Controller
{
    /**
     * Driver accounts for the mobile app: who drives which truck and who is on the road now.
     */
    public function index(): Response
    {
        $collectedToday = BinCollection::where('collected_at', '>=', now()->startOfDay())
            ->whereNotNull('user_id')
            ->selectRaw('user_id, count(*) AS total')
            ->groupBy('user_id')
            ->pluck('total', 'user_id');

        $drivers = User::where('role', User::ROLE_DRIVER)
            ->with([
                'zone:id,name',
                'truck:id,name,plate,driver_id',
                'activeShift.truck:id,name',
                'shifts' => fn ($query) => $query->whereNotNull('ended_at')->latest('started_at')->limit(5)->with('truck:id,name')->withCount('collections'),
            ])
            ->withCount('tokens')
            ->orderBy('name')
            ->get();

        $trucks = Truck::with(['driver:id,name', 'activeShift'])->orderBy('name')->get();

        return Inertia::render('Drivers', [
            'generatedAt' => now()->toIso8601ZuluString(),
            'drivers' => $drivers->map(fn (User $driver) => [
                'id' => $driver->id,
                'name' => $driver->name,
                'email' => $driver->email,
                'phone' => $driver->phone,
                'zoneId' => $driver->zone_id,
                'zoneName' => $driver->zone?->name,
                'truckId' => $driver->truck?->id,
                'truckName' => $driver->truck ? "{$driver->truck->name} · {$driver->truck->plate}" : null,
                'devices' => $driver->tokens_count,
                'collectedToday' => (int) ($collectedToday[$driver->id] ?? 0),
                'createdAt' => $driver->created_at?->toIso8601ZuluString(),
                'recentShifts' => $driver->shifts->map(fn (Shift $shift) => [
                    'id' => $shift->id,
                    'truckName' => $shift->truck?->name,
                    'startedAt' => $shift->started_at->toIso8601ZuluString(),
                    'endedAt' => $shift->ended_at->toIso8601ZuluString(),
                    'distanceMetres' => $shift->distance_metres,
                    'collections' => $shift->collections_count,
                ]),
                'shift' => $driver->activeShift ? [
                    'id' => $driver->activeShift->id,
                    'startedAt' => $driver->activeShift->started_at->toIso8601ZuluString(),
                    'distanceMetres' => $driver->activeShift->distance_metres,
                    'truckName' => $driver->activeShift->truck?->name,
                ] : null,
            ]),
            'trucks' => $trucks->map(fn (Truck $truck) => $truck->present()),
            'zones' => ZoneController::options(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        $driver = DB::transaction(function () use ($data) {
            $driver = User::create([...collect($data)->except('truck_id')->all(), 'role' => User::ROLE_DRIVER]);
            $this->assignTruck($driver, $data['truck_id'] ?? null);
            Audit::log('driver.created', "Created driver account for {$driver->email}", ['user_id' => $driver->id]);

            return $driver;
        });

        return back()->with('success', "Driver account created for {$driver->name}. They can now sign in to the driver app.");
    }

    public function update(Request $request, User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);
        $data = $this->validated($request, $driver);

        $changes = DB::transaction(function () use ($driver, $data) {
            $driver->fill(collect($data)->except('truck_id')->all());
            $changes = array_keys($driver->getDirty());
            $driver->save();

            if (($data['truck_id'] ?? null) !== $driver->truck?->id) {
                $this->assignTruck($driver, $data['truck_id'] ?? null);
                $changes[] = 'truck';
            }

            Audit::log('driver.updated', "Updated driver {$driver->email}", ['user_id' => $driver->id, 'changed' => $changes]);

            return $changes;
        });

        // A new zone or truck changes which bins are on the driver's round.
        if (array_intersect($changes, ['zone_id', 'truck'])) {
            DriverPush::roundChanged(collect([$driver]), 'Your admin changed your '.(in_array('truck', $changes, true) ? 'truck' : 'zone').'. Refresh your route.');
        }

        return back()->with('success', "{$driver->name} saved.");
    }

    public function destroy(User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);

        DB::transaction(function () use ($driver) {
            $driver->tokens()->delete();
            $driver->delete();
            Audit::log('driver.deleted', "Deleted driver {$driver->email}", ['user_id' => $driver->id]);
        });

        return back()->with('success', "{$driver->name}'s account was deleted.");
    }

    /**
     * Give the driver a new password, optionally signing them out of the app everywhere so a
     * lost or shared phone stops working.
     */
    public function resetPassword(Request $request, User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);

        $data = $request->validate([
            'password' => ['required', Password::min(10)],
            'sign_out' => ['boolean'],
        ]);

        $signedOut = DB::transaction(function () use ($request, $driver, $data) {
            $driver->update(['password' => $data['password']]);
            $signedOut = $request->boolean('sign_out') ? $driver->tokens()->delete() : 0;
            Audit::log('driver.password_reset', "Reset the password of {$driver->email}", ['user_id' => $driver->id, 'signed_out_devices' => $signedOut]);

            return $signedOut;
        });

        return back()->with('success', "{$driver->name}'s password was reset.".($signedOut ? ' They were signed out of the driver app.' : ''));
    }

    /**
     * Sign the driver out of the app on every device, e.g. after a lost phone.
     */
    public function signOut(User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);

        DB::transaction(function () use ($driver) {
            $count = $driver->tokens()->delete();
            Audit::log('driver.signed_out', "Signed {$driver->email} out of the driver app on {$count} device(s)", ['user_id' => $driver->id]);
        });

        return back()->with('success', "{$driver->name} was signed out of the driver app.");
    }

    /**
     * End a shift the driver forgot to end in the app.
     */
    public function endShift(User $driver): RedirectResponse
    {
        abort_unless($driver->isDriver(), 404);

        if ($shift = $driver->activeShift) {
            DB::transaction(function () use ($driver, $shift) {
                $shift->end();
                Audit::log('shift.ended', "Ended {$driver->name}'s shift from the admin", ['shift_id' => $shift->id]);
            });
        }

        return back()->with('success', "{$driver->name}'s shift has ended.");
    }

    /**
     * Give the driver this truck (taking it from whoever had it), or none. A truck out on
     * someone else's shift cannot be reassigned until that shift ends. Runs inside the
     * caller's transaction; the truck row is locked so a shift cannot start on it meanwhile.
     */
    protected function assignTruck(User $driver, ?int $truckId): void
    {
        if ($truckId !== null) {
            $truck = Truck::with('activeShift')->lockForUpdate()->findOrFail($truckId);

            if (! $truck->active && $truck->driver_id !== $driver->id) {
                throw ValidationException::withMessages(['truck_id' => "{$truck->name} is out of service."]);
            }

            if ($truck->activeShift && $truck->activeShift->user_id !== $driver->id) {
                throw ValidationException::withMessages(['truck_id' => "{$truck->name} is out on another driver's shift."]);
            }
        }

        Truck::where('driver_id', $driver->id)->update(['driver_id' => null]);

        if ($truckId !== null) {
            Truck::whereKey($truckId)->update(['driver_id' => $driver->id]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    protected function validated(Request $request, ?User $driver = null): array
    {
        // Stored in lower case so the driver app's sign-in matches however the driver types it.
        $request->merge(['email' => Str::lower(trim((string) $request->input('email')))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($driver)],
            'phone' => ['nullable', 'string', 'max:30'],
            'zone_id' => ['nullable', 'integer', Rule::exists('zones', 'id')],
            'truck_id' => ['nullable', 'integer', Rule::exists('trucks', 'id')],
            'password' => [$driver ? 'exclude' : 'required', Password::min(10)],
        ]);
    }
}
