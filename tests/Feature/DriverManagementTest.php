<?php

namespace Tests\Feature;

use App\Models\PushToken;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Models\Zone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class DriverManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_admin_creates_a_driver_with_a_truck(): void
    {
        $truck = Truck::factory()->create();

        $this->actingAs(User::factory()->admin()->create())
            ->post(route('drivers.store'), [
                'name' => 'Sam Driver',
                'email' => 'sam@example.com',
                'phone' => '+977 9800000000',
                'password' => 'long-enough-password',
                'truck_id' => $truck->id,
            ])
            ->assertSessionHasNoErrors();

        $driver = User::where('email', 'sam@example.com')->firstOrFail();
        $this->assertSame(User::ROLE_DRIVER, $driver->role);
        $this->assertSame($driver->id, $truck->fresh()->driver_id);
    }

    public function test_reassigning_a_truck_takes_it_from_its_previous_driver(): void
    {
        $first = User::factory()->driver()->create();
        $second = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($first)->create();

        $this->actingAs(User::factory()->admin()->create())
            ->put(route('drivers.update', $second), [...$second->only('name', 'email'), 'truck_id' => $truck->id])
            ->assertSessionHasNoErrors();

        $this->assertSame($second->id, $truck->fresh()->driver_id);
        $this->assertNull($first->fresh()->truck);
    }

    public function test_a_truck_on_another_drivers_shift_cannot_be_reassigned(): void
    {
        $first = User::factory()->driver()->create();
        $second = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($first)->create();
        Shift::start($first);

        $this->actingAs(User::factory()->admin()->create())
            ->put(route('drivers.update', $second), [...$second->only('name', 'email'), 'truck_id' => $truck->id])
            ->assertSessionHasErrors('truck_id');

        $this->assertSame($first->id, $truck->fresh()->driver_id);
    }

    public function test_a_rejected_truck_assignment_rolls_back_the_rest_of_the_edit(): void
    {
        $first = User::factory()->driver()->create();
        $second = User::factory()->driver()->create(['name' => 'Original Name']);
        $ownTruck = Truck::factory()->assignedTo($second)->create();
        $busyTruck = Truck::factory()->assignedTo($first)->create();
        Shift::start($first);

        $this->actingAs(User::factory()->admin()->create())
            ->put(route('drivers.update', $second), ['name' => 'New Name', 'email' => $second->email, 'truck_id' => $busyTruck->id])
            ->assertSessionHasErrors('truck_id');

        $this->assertSame('Original Name', $second->fresh()->name);
        $this->assertSame($second->id, $ownTruck->fresh()->driver_id);
        $this->assertDatabaseMissing('audit_logs', ['action' => 'driver.updated']);
    }

    public function test_drivers_page_lists_drivers_and_the_users_page_does_not(): void
    {
        $admin = User::factory()->admin()->create();
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();

        $this->actingAs($admin)->get(route('drivers.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Drivers', shouldExist: false)->has('drivers', 1)->has('trucks', 1));

        $this->actingAs($admin)->get(route('trucks.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Trucks', shouldExist: false)->has('trucks', 1)->where('trucks.0.driverId', $driver->id));

        $this->actingAs($admin)->get(route('users.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('users', 1)->where('users.0.id', $admin->id));

        $this->actingAs($admin)->put(route('users.update', $driver), [...$driver->only('name', 'email'), 'role' => 'admin'])->assertNotFound();
    }

    public function test_drivers_page_includes_each_drivers_last_five_finished_shifts(): void
    {
        $driver = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($driver)->create();
        Shift::factory()->ended()->count(6)->for($driver, 'driver')->for($truck)->create();
        Shift::factory()->for($driver, 'driver')->for($truck)->create(['ended_at' => null]);

        $this->actingAs(User::factory()->admin()->create())->get(route('drivers.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('drivers.0.recentShifts', 5)->where('drivers.0.recentShifts.0.truckName', $truck->name));
    }

    public function test_editing_a_driver_does_not_change_their_password(): void
    {
        $driver = User::factory()->driver()->create(['password' => 'original-password']);

        $this->actingAs(User::factory()->admin()->create())
            ->put(route('drivers.update', $driver), ['name' => 'Renamed', 'email' => $driver->email, 'password' => 'sneaky-new-password'])
            ->assertSessionHasNoErrors();

        $this->assertSame('Renamed', $driver->fresh()->name);
        $this->assertTrue(Hash::check('original-password', $driver->fresh()->password));
    }

    public function test_moving_a_driver_to_another_zone_pushes_a_route_refresh_to_their_phone(): void
    {
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok']]])]);
        $driver = User::factory()->driver()->create();
        PushToken::create(['user_id' => $driver->id, 'token' => 'ExponentPushToken[abc]']);
        $zone = Zone::factory()->create();

        $this->actingAs(User::factory()->admin()->create())
            ->put(route('drivers.update', $driver), ['name' => $driver->name, 'email' => $driver->email, 'zone_id' => $zone->id])
            ->assertSessionHasNoErrors();

        $this->assertSame($zone->id, $driver->fresh()->zone_id);
        Http::assertSent(fn ($request) => $request[0]['to'] === 'ExponentPushToken[abc]' && str_contains($request[0]['body'], 'changed your zone'));
    }

    public function test_admin_resets_a_drivers_password_and_can_sign_them_out(): void
    {
        $driver = User::factory()->driver()->create();
        $driver->createToken('phone', ['driver']);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('drivers.password', $driver), ['password' => 'short'])->assertSessionHasErrors('password');

        $this->actingAs($admin)
            ->post(route('drivers.password', $driver), ['password' => 'brand-new-password', 'sign_out' => true])
            ->assertSessionHasNoErrors();

        $this->assertTrue(Hash::check('brand-new-password', $driver->fresh()->password));
        $this->assertSame(0, $driver->tokens()->count());
    }

    public function test_admin_can_sign_a_driver_out_and_end_their_shift(): void
    {
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        $driver->createToken('Pixel 8');
        $shift = Shift::start($driver);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('drivers.sign-out', $driver))->assertSessionHasNoErrors();
        $this->actingAs($admin)->post(route('drivers.end-shift', $driver))->assertSessionHasNoErrors();

        $this->assertSame(0, $driver->tokens()->count());
        $this->assertNotNull($shift->fresh()->ended_at);
    }

    public function test_only_admins_manage_drivers_and_trucks(): void
    {
        $this->actingAs(User::factory()->driver()->create());

        $this->get(route('drivers.index'))->assertForbidden();
        $this->get(route('trucks.index'))->assertForbidden();
        $this->post(route('trucks.store'), ['name' => 'T', 'plate' => 'AB-1'])->assertForbidden();
    }
}
