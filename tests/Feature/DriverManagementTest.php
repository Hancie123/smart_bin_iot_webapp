<?php

namespace Tests\Feature;

use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
