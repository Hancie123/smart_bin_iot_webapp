<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use App\Models\User;
use App\Models\Zone;
use App\Support\FillForecast;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class CollectionOperationsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_a_fill_drop_is_logged_and_a_driver_claims_it_instead_of_adding_another(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 85)->create();
        $driver = User::factory()->create(['role' => User::ROLE_DRIVER]);

        $sensed = BinCollection::recordFromSensor($bin, 85);
        $bin->save();

        $this->actingAs($driver)->post(route('bins.collections.store', $bin))->assertSessionHasNoErrors();

        $this->assertSame(1, BinCollection::count());
        $this->assertSame($driver->id, $sensed->fresh()->user_id);
        $this->assertSame(BinCollection::SOURCE_DRIVER, $sensed->fresh()->source);
        $this->assertSame(85, $sensed->fresh()->fill_before);
        $this->assertNotNull($bin->fresh()->last_emptied_at);
    }

    public function test_a_fill_drop_after_a_driver_marked_the_bin_is_not_counted_twice(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 90)->create();
        BinCollection::markByDriver($bin, User::factory()->create(['role' => User::ROLE_DRIVER]));

        $this->assertNull(BinCollection::recordFromSensor($bin, 90));
        $this->assertSame(1, BinCollection::count());
    }

    public function test_family_members_cannot_mark_bins_emptied(): void
    {
        $bin = Bin::factory()->create();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_FAMILY]))
            ->post(route('bins.collections.store', $bin))
            ->assertForbidden();
    }

    public function test_the_collection_log_filters_by_driver(): void
    {
        $alice = User::factory()->create(['role' => User::ROLE_DRIVER, 'name' => 'Alice']);
        $bob = User::factory()->create(['role' => User::ROLE_DRIVER, 'name' => 'Bob']);
        BinCollection::factory()->create(['user_id' => $alice->id, 'source' => BinCollection::SOURCE_DRIVER]);
        BinCollection::factory()->create(['user_id' => $bob->id, 'source' => BinCollection::SOURCE_DRIVER]);
        BinCollection::factory()->create();

        $this->actingAs($alice)
            ->get(route('collections.index', ['driver' => $alice->id]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Collections', shouldExist: false)
                ->has('collections.data', 1)
                ->where('collections.data.0.driver', 'Alice')
                ->where('counts.week', 3)
                ->where('counts.confirmedWeek', 2));
    }

    public function test_fill_rate_and_time_to_full_come_from_the_trend_since_the_last_emptying(): void
    {
        Settings::set(['bin_full_percent' => 90]);
        $bin = Bin::factory()->reporting(fillPercent: 70)->create(['last_emptied_at' => now()->subHours(10)->subMinute()]);

        // Before the emptying the bin was full; those readings must not count.
        BinReading::factory()->for($bin)->create(['time' => now()->subHours(12), 'fill_percent' => 95]);
        foreach (range(10, 0) as $hoursAgo) {
            BinReading::factory()->for($bin)->create(['time' => now()->subHours($hoursAgo), 'fill_percent' => 70 - 5 * $hoursAgo]);
        }

        $forecast = (new FillForecast)->compute(CarbonImmutable::now())[$bin->id];

        $this->assertSame(5.0, $forecast['ratePerHour']);
        $this->assertSame(4.0, $forecast['hoursToFull']);
        $this->assertNotNull($forecast['fullAt']);
    }

    public function test_a_bin_that_is_not_filling_has_no_forecast(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 40)->create();
        foreach (range(6, 0) as $hoursAgo) {
            BinReading::factory()->for($bin)->create(['time' => now()->subHours($hoursAgo), 'fill_percent' => 40]);
        }

        $this->assertNull((new FillForecast)->compute(CarbonImmutable::now())[$bin->id]['hoursToFull']);
    }

    public function test_the_route_takes_due_bins_in_the_chosen_zone_in_driving_order_from_the_depot(): void
    {
        Settings::set(['depot_latitude' => 27.70, 'depot_longitude' => 85.30, 'depot_name' => 'Yard', 'route_fill_threshold' => 75]);
        $ward = Zone::factory()->create(['name' => 'Ward 5']);
        $market = Zone::factory()->create(['name' => 'Market']);

        $far = Bin::factory()->reporting(fillPercent: 80)->create(['name' => 'Far', 'zone_id' => $ward->id, 'latitude' => 27.70, 'longitude' => 85.33]);
        $near = Bin::factory()->reporting(fillPercent: 95)->create(['name' => 'Near', 'zone_id' => $ward->id, 'latitude' => 27.70, 'longitude' => 85.31]);
        Bin::factory()->reporting(fillPercent: 40)->create(['name' => 'Not due', 'zone_id' => $ward->id, 'latitude' => 27.70, 'longitude' => 85.32]);
        Bin::factory()->reporting(fillPercent: 99)->create(['name' => 'Other zone', 'zone_id' => $market->id, 'latitude' => 27.70, 'longitude' => 85.32]);
        Bin::factory()->reporting(fillPercent: 90)->create(['name' => 'No GPS', 'zone_id' => $ward->id, 'latitude' => null, 'longitude' => null]);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_FAMILY]))
            ->get(route('routes.index', ['zone' => $ward->id]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Routes', shouldExist: false)
                ->where('start.label', 'Yard')
                ->has('stops', 2)
                ->where('stops.0.name', $near->name)
                ->where('stops.1.name', $far->name)
                ->where('unlocated.0.name', 'No GPS')
                ->has('mapsLinks', 1));
    }

    public function test_routes_can_be_planned_per_waste_type(): void
    {
        Bin::factory()->reporting(fillPercent: 90)->create(['name' => 'Food', 'waste_type' => Bin::WASTE_ORGANIC]);
        Bin::factory()->reporting(fillPercent: 90)->create(['name' => 'Bottles', 'waste_type' => Bin::WASTE_GLASS]);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->get(route('routes.index', ['type' => Bin::WASTE_GLASS]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('stops', 1)
                ->where('stops.0.name', 'Bottles'));
    }

    public function test_a_driver_sees_due_bins_in_their_zone_and_what_they_emptied_today(): void
    {
        $zone = Zone::factory()->create();
        $driver = User::factory()->create(['role' => User::ROLE_DRIVER, 'zone_id' => $zone->id]);

        Bin::factory()->reporting(fillPercent: 92)->create(['name' => 'Due', 'zone_id' => $zone->id]);
        Bin::factory()->reporting(fillPercent: 20)->create(['name' => 'Low', 'zone_id' => $zone->id]);
        Bin::factory()->reporting(fillPercent: 95)->create(['name' => 'Elsewhere']);
        $done = Bin::factory()->reporting(fillPercent: 95)->create(['name' => 'Done', 'zone_id' => $zone->id]);
        BinCollection::markByDriver($done, $driver);

        $this->actingAs($driver)
            ->get(route('today'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Today', shouldExist: false)
                ->has('stops', 1)
                ->where('stops.0.name', 'Due')
                ->has('emptied', 1)
                ->where('emptied.0.bin.name', 'Done'));
    }

    public function test_family_members_have_no_driver_screen(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_FAMILY]))->get(route('today'))->assertForbidden();
    }
}
