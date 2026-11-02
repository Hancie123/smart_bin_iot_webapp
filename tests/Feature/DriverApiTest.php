<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Models\Zone;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DriverApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_driver_signs_in_and_gets_a_token_with_their_truck(): void
    {
        $driver = User::factory()->driver()->create(['email' => 'driver@example.com']);
        Truck::factory()->assignedTo($driver)->create(['name' => 'Truck 7']);

        $response = $this->postJson(route('api.v1.auth.login'), [
            'email' => 'driver@example.com',
            'password' => 'password',
            'device_name' => 'Pixel 8',
        ]);

        $response->assertOk()
            ->assertJsonStructure(['token', 'expires_at', 'driver' => ['id', 'name', 'truck' => ['id', 'name', 'plate']]])
            ->assertJsonPath('driver.truck.name', 'Truck 7');

        $this->withToken($response->json('token'))->getJson(route('api.v1.me'))->assertOk()->assertJsonPath('data.email', 'driver@example.com');
    }

    public function test_signing_in_again_on_the_same_device_replaces_its_token(): void
    {
        $driver = User::factory()->driver()->create(['email' => 'driver@example.com']);
        $credentials = ['email' => 'driver@example.com', 'password' => 'password', 'device_name' => 'Pixel 8'];

        $this->postJson(route('api.v1.auth.login'), $credentials)->assertOk();
        $this->postJson(route('api.v1.auth.login'), $credentials)->assertOk();

        $this->assertSame(1, $driver->tokens()->count());
    }

    public function test_the_email_matches_whatever_its_letter_case(): void
    {
        User::factory()->driver()->create(['email' => 'Ram.Driver@Example.com']);

        $this->postJson(route('api.v1.auth.login'), ['email' => 'ram.driver@example.com', 'password' => 'password', 'device_name' => 'Pixel 8'])->assertOk();
    }

    public function test_wrong_password_and_non_driver_accounts_cannot_sign_in(): void
    {
        User::factory()->driver()->create(['email' => 'driver@example.com']);
        User::factory()->admin()->create(['email' => 'admin@example.com']);

        $this->postJson(route('api.v1.auth.login'), ['email' => 'driver@example.com', 'password' => 'wrong', 'device_name' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson(route('api.v1.auth.login'), ['email' => 'admin@example.com', 'password' => 'password', 'device_name' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_the_api_needs_a_driver_token(): void
    {
        $this->getJson(route('api.v1.me'))->assertUnauthorized();

        Sanctum::actingAs(User::factory()->viewer()->create());
        $this->getJson(route('api.v1.me'))->assertForbidden();
    }

    public function test_logout_revokes_the_token(): void
    {
        $driver = User::factory()->driver()->create();
        $token = $driver->createToken('Pixel 8')->plainTextToken;

        $this->withToken($token)->postJson(route('api.v1.auth.logout'))->assertOk();

        $this->assertSame(0, $driver->tokens()->count());
    }

    public function test_a_driver_starts_a_shift_in_their_truck_and_starting_again_returns_it(): void
    {
        $driver = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);

        $first = $this->postJson(route('api.v1.shift.start'))->assertCreated()->assertJsonPath('data.truck_id', $truck->id);
        $this->postJson(route('api.v1.shift.start'))->assertOk()->assertJsonPath('data.id', $first->json('data.id'));

        $this->assertSame(1, Shift::count());
    }

    public function test_a_driver_without_a_truck_cannot_start_a_shift(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.shift.start'))->assertUnprocessable()->assertJsonValidationErrors('truck');
    }

    public function test_positions_move_the_truck_and_add_up_distance_ignoring_jitter_and_bad_fixes(): void
    {
        $driver = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);
        $this->postJson(route('api.v1.shift.start'))->assertCreated();

        $at = fn (int $seconds) => now()->addSeconds($seconds)->toIso8601ZuluString();

        // ~111 m north per 0.001° of latitude. Sent out of order, as an offline buffer might.
        $this->postJson(route('api.v1.shift.positions'), ['positions' => [
            ['latitude' => 27.7010, 'longitude' => 85.3000, 'recorded_at' => $at(20), 'speed' => 10, 'heading' => 0, 'accuracy' => 5],
            ['latitude' => 27.7000, 'longitude' => 85.3000, 'recorded_at' => $at(0), 'accuracy' => 5],
            ['latitude' => 27.70101, 'longitude' => 85.3000, 'recorded_at' => $at(25), 'accuracy' => 5],
            ['latitude' => 27.8000, 'longitude' => 85.3000, 'recorded_at' => $at(30), 'accuracy' => 500],
        ]])->assertOk()->assertJsonPath('stored', 4);

        $shift = $driver->activeShift()->first();
        $this->assertEqualsWithDelta(111, $shift->distance_metres, 2);
        $this->assertSame(4, $shift->positions()->count());

        $truck->refresh();
        $this->assertEqualsWithDelta(27.7010, $truck->last_latitude, 0.00001, 'Jitter and an inaccurate fix do not move the truck');
        $this->assertSame($at(25), $truck->last_position_at->toIso8601ZuluString(), 'The parked report still refreshes when it was last heard from');
        $this->assertSame(36.0, $shift->positions()->orderBy('time')->get()[1]->speed_kmh, 'Speed arrives in m/s and is stored in km/h');
    }

    public function test_positions_need_a_running_shift(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.shift.positions'), ['positions' => [['latitude' => 1, 'longitude' => 1, 'recorded_at' => now()->toIso8601ZuluString()]]])
            ->assertUnprocessable()->assertJsonValidationErrors('shift');
    }

    public function test_the_round_lists_the_drivers_due_bins_in_order_with_navigation_links(): void
    {
        Settings::set(['route_fill_threshold' => 75]);
        $zone = Zone::factory()->create();
        $driver = User::factory()->driver()->create(['zone_id' => $zone->id]);
        Sanctum::actingAs($driver);

        $near = Bin::factory()->reporting(fillPercent: 90)->create(['zone_id' => $zone->id, 'latitude' => 27.701, 'longitude' => 85.300]);
        $far = Bin::factory()->reporting(fillPercent: 80)->create(['zone_id' => $zone->id, 'latitude' => 27.710, 'longitude' => 85.300]);
        Bin::factory()->reporting(fillPercent: 20)->create(['zone_id' => $zone->id]);
        Bin::factory()->reporting(fillPercent: 99)->create();

        $this->getJson(route('api.v1.round', ['latitude' => 27.700, 'longitude' => 85.300]))
            ->assertOk()
            ->assertJsonCount(2, 'stops')
            ->assertJsonPath('stops.0.id', $near->id)
            ->assertJsonPath('stops.1.id', $far->id)
            ->assertJsonPath('next_stop.id', $near->id)
            ->assertJsonPath('start.label', 'Your location')
            ->assertJson(fn ($json) => $json->where('next_stop.navigation.google_maps', fn (string $url) => str_contains($url, 'dir_action=navigate'))->etc());
    }

    public function test_marking_a_bin_emptied_links_it_to_the_shift_and_drops_it_from_the_round(): void
    {
        Settings::set(['route_fill_threshold' => 75]);
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);
        $shift = $this->postJson(route('api.v1.shift.start'))->json('data.id');
        $bin = Bin::factory()->reporting(fillPercent: 95)->create();

        $this->postJson(route('api.v1.bins.collect', $bin))->assertCreated();

        $this->assertSame($shift, BinCollection::firstOrFail()->shift_id);
        $this->getJson(route('api.v1.round'))->assertOk()->assertJsonCount(0, 'stops')->assertJsonCount(1, 'emptied_today');
    }

    public function test_a_zoned_driver_cannot_touch_bins_outside_their_zone(): void
    {
        $driver = User::factory()->driver()->create(['zone_id' => Zone::factory()->create()->id]);
        $elsewhere = Bin::factory()->create(['zone_id' => Zone::factory()->create()->id]);
        Sanctum::actingAs($driver);

        $this->getJson(route('api.v1.bins.show', $elsewhere))->assertForbidden();
        $this->postJson(route('api.v1.bins.collect', $elsewhere))->assertForbidden();
        $this->assertSame(0, BinCollection::count());
    }

    public function test_ending_the_shift_stops_tracking(): void
    {
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);
        $this->postJson(route('api.v1.shift.start'));

        $this->postJson(route('api.v1.shift.end'))->assertOk()->assertJsonPath('data.ended_at', fn ($value) => $value !== null);
        $this->postJson(route('api.v1.shift.end'))->assertUnprocessable();
    }
}
