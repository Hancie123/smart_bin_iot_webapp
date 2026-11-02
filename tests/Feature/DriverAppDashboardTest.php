<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReport;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Models\Zone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DriverAppDashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_dashboard_sums_up_the_drivers_day_week_and_zone(): void
    {
        $zone = Zone::factory()->create(['name' => 'North']);
        $driver = User::factory()->driver()->create(['zone_id' => $zone->id]);
        $truck = Truck::factory()->assignedTo($driver)->create();
        $shift = Shift::factory()->create(['user_id' => $driver->id, 'truck_id' => $truck->id, 'distance_metres' => 4200]);

        $full = Bin::factory()->create(['zone_id' => $zone->id, 'fill_percent' => 95]);
        Bin::factory()->create(['zone_id' => $zone->id, 'fill_percent' => 10]);
        Bin::factory()->create(['fill_percent' => 99]);

        BinCollection::factory()->create(['bin_id' => $full->id, 'user_id' => $driver->id, 'shift_id' => $shift->id, 'source' => BinCollection::SOURCE_DRIVER, 'verified' => true]);
        BinCollection::factory()->create(['bin_id' => $full->id, 'user_id' => $driver->id, 'source' => BinCollection::SOURCE_DRIVER, 'verified' => false, 'collected_at' => now()->subDays(3)]);
        BinReport::factory()->create(['user_id' => $driver->id, 'bin_id' => $full->id]);

        Sanctum::actingAs($driver, ['driver']);

        $this->getJson(route('api.v1.dashboard'))
            ->assertOk()
            ->assertJsonPath('today.bins_emptied', 1)
            ->assertJsonPath('today.distance_metres', 4200)
            ->assertJsonPath('week.bins_emptied', 2)
            ->assertJsonPath('week.verified_percent', 50)
            ->assertJsonPath('zone.name', 'North')
            ->assertJsonPath('zone.bins', 2)
            ->assertJsonPath('zone.full', 1)
            ->assertJsonPath('open_reports', 1)
            ->assertJsonCount(7, 'days')
            ->assertJsonCount(2, 'recent_collections');
    }

    public function test_shift_and_collection_history_is_the_drivers_own_newest_first(): void
    {
        $driver = User::factory()->driver()->create();
        $truck = Truck::factory()->assignedTo($driver)->create(['name' => 'Truck 3']);
        Shift::factory()->ended()->create(['user_id' => $driver->id, 'truck_id' => $truck->id, 'started_at' => now()->subDays(2)]);
        $latest = Shift::factory()->ended()->create(['user_id' => $driver->id, 'truck_id' => $truck->id, 'started_at' => now()->subHours(3)]);
        Shift::factory()->ended()->create();

        BinCollection::factory()->create(['user_id' => $driver->id, 'source' => BinCollection::SOURCE_DRIVER]);
        BinCollection::factory()->create();

        Sanctum::actingAs($driver, ['driver']);

        $this->getJson(route('api.v1.shifts.index'))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $latest->id)
            ->assertJsonPath('data.0.truck.name', 'Truck 3')
            ->assertJsonPath('data.0.bins_emptied', 0)
            ->assertJsonPath('meta.total', 2);

        $this->getJson(route('api.v1.collections.index'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonStructure(['data' => [['id', 'collectedAt', 'bin' => ['name']]], 'meta' => ['current_page', 'last_page', 'total']]);
    }

    public function test_bins_lists_the_drivers_zone_fullest_first_with_filters(): void
    {
        $zone = Zone::factory()->create();
        $driver = User::factory()->driver()->create(['zone_id' => $zone->id]);
        Bin::factory()->create(['zone_id' => $zone->id, 'name' => 'Market Street', 'fill_percent' => 40]);
        Bin::factory()->create(['zone_id' => $zone->id, 'name' => 'Park Gate', 'fill_percent' => 96]);
        Bin::factory()->create(['name' => 'Elsewhere', 'fill_percent' => 99]);

        Sanctum::actingAs($driver, ['driver']);

        $this->getJson(route('api.v1.bins.index'))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.name', 'Park Gate');

        $this->getJson(route('api.v1.bins.index', ['fill_level' => Bin::FILL_FULL]))->assertJsonCount(1, 'data');
        $this->getJson(route('api.v1.bins.index', ['search' => 'market']))->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Market Street');
    }

    public function test_reports_lists_only_the_drivers_reports_with_their_status(): void
    {
        $driver = User::factory()->driver()->create();
        BinReport::factory()->create(['user_id' => $driver->id, 'kind' => 'damaged']);
        BinReport::factory()->create();

        Sanctum::actingAs($driver, ['driver']);

        $this->getJson(route('api.v1.reports.index'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kind', 'damaged')
            ->assertJsonPath('data.0.resolvedAt', null)
            ->assertJsonPath('data.0.hasPhoto', false)
            ->assertJsonMissingPath('data.0.photoUrl');
    }

    public function test_a_driver_updates_their_phone_and_changes_their_password(): void
    {
        $driver = User::factory()->driver()->create();
        Sanctum::actingAs($driver, ['driver']);

        $this->patchJson(route('api.v1.me.update'), ['phone' => '+27 82 555 0101'])
            ->assertOk()
            ->assertJsonPath('data.phone', '+27 82 555 0101');

        $this->putJson(route('api.v1.me.password'), ['current_password' => 'wrong', 'password' => 'new-Password-123', 'password_confirmation' => 'new-Password-123'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('current_password');

        $this->putJson(route('api.v1.me.password'), ['current_password' => 'password', 'password' => 'new-Password-123', 'password_confirmation' => 'new-Password-123'])
            ->assertOk();

        $this->assertTrue(Hash::check('new-Password-123', $driver->fresh()->password));
    }
}
