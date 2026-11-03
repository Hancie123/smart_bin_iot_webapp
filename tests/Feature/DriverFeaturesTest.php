<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReport;
use App\Models\PushToken;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Support\AlertEngine;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DriverFeaturesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    /**
     * @return array{0: User, 1: Shift}
     */
    protected function driverOnShift(): array
    {
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);
        $this->postJson(route('api.v1.shift.start'))->assertCreated();

        return [$driver, $driver->activeShift()->firstOrFail()];
    }

    protected function at(int $seconds): string
    {
        return now()->addSeconds($seconds)->toIso8601ZuluString();
    }

    public function test_stopping_next_to_a_bin_records_a_visit_but_driving_past_does_not(): void
    {
        [, $shift] = $this->driverOnShift();
        $stoppedAt = Bin::factory()->create(['latitude' => 27.7000, 'longitude' => 85.3000]);
        $drivenPast = Bin::factory()->create(['latitude' => 27.7100, 'longitude' => 85.3000]);
        $farAway = Bin::factory()->create(['latitude' => 27.7000, 'longitude' => 85.3100]);

        $this->postJson(route('api.v1.shift.positions'), ['positions' => [
            ['latitude' => 27.70010, 'longitude' => 85.3000, 'recorded_at' => $this->at(5), 'speed' => 0.4, 'accuracy' => 8],
            ['latitude' => 27.71005, 'longitude' => 85.3000, 'recorded_at' => $this->at(60), 'speed' => 12, 'accuracy' => 8],
        ]])->assertOk();

        $this->assertSame([$stoppedAt->id], $shift->visits()->pluck('bin_id')->all());
        $this->assertNotContains($drivenPast->id, $shift->visits()->pluck('bin_id'));
        $this->assertNotContains($farAway->id, $shift->visits()->pluck('bin_id'));
    }

    public function test_emptied_without_a_visit_is_flagged_and_verified_once_late_points_arrive(): void
    {
        [, $shift] = $this->driverOnShift();
        $bin = Bin::factory()->reporting(fillPercent: 90)->create(['latitude' => 27.7000, 'longitude' => 85.3000]);

        $this->postJson(route('api.v1.bins.collect', $bin))->assertCreated()->assertJsonPath('verified', false);

        // The phone was offline at the bin; its queued fixes arrive afterwards.
        $this->postJson(route('api.v1.shift.positions'), ['positions' => [
            ['latitude' => 27.70005, 'longitude' => 85.3000, 'recorded_at' => $this->at(1), 'speed' => 0, 'accuracy' => 6],
        ]])->assertOk();

        $this->assertTrue(BinCollection::firstOrFail()->verified);
        $this->assertSame($shift->id, BinCollection::firstOrFail()->shift_id);
    }

    public function test_starting_a_shift_snapshots_the_planned_round(): void
    {
        Settings::set(['route_fill_threshold' => 75]);
        Bin::factory()->reporting(fillPercent: 90)->create(['latitude' => 27.701, 'longitude' => 85.300]);
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);

        $this->postJson(route('api.v1.shift.start'), ['latitude' => 27.700, 'longitude' => 85.300])->assertCreated();

        $shift = $driver->activeShift()->firstOrFail();
        $this->assertCount(1, $shift->planned_route['stops']);
        $this->assertSame('Shift start', $shift->planned_route['start']['label']);
        $this->assertGreaterThan(100, $shift->planned_metres);
    }

    public function test_a_driver_reports_a_bin_with_a_photo_and_it_raises_an_alert_until_resolved(): void
    {
        Storage::fake(BinReport::DISK);
        [$driver] = $this->driverOnShift();
        $bin = Bin::factory()->reporting()->create();

        $this->post(route('api.v1.bins.reports.store', $bin), [
            'kind' => 'overflowing',
            'note' => 'Rubbish all over the pavement',
            'photo' => UploadedFile::fake()->image('bin.jpg'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $report = BinReport::firstOrFail();
        Storage::disk(BinReport::DISK)->assertExists($report->photo_path);

        app(AlertEngine::class)->run();
        $alert = Alert::where('rule', 'bin_report')->firstOrFail();
        $this->assertSame(Alert::SEVERITY_CRITICAL, $alert->severity);

        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->get(route('reports.photo', $report))->assertOk();
        $this->actingAs($admin)->post(route('reports.resolve', $report))->assertSessionHasNoErrors();

        app(AlertEngine::class)->run();
        $this->assertNotNull($alert->fresh()->resolved_at);
    }

    public function test_photo_reports_need_a_valid_kind_and_image(): void
    {
        $this->driverOnShift();
        $bin = Bin::factory()->create();

        $this->post(route('api.v1.bins.reports.store', $bin), ['kind' => 'exploded', 'photo' => UploadedFile::fake()->create('virus.exe', 10)], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['kind', 'photo']);
    }

    public function test_a_bin_filling_up_pushes_a_notification_to_its_zones_drivers(): void
    {
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok'], ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]]])]);
        $driver = User::factory()->driver()->create();
        Sanctum::actingAs($driver);
        $this->postJson(route('api.v1.devices.push-token.store'), ['token' => 'ExponentPushToken[abc]', 'platform' => 'android'])->assertCreated();
        PushToken::create(['user_id' => $driver->id, 'token' => 'ExponentPushToken[old]']);

        Bin::factory()->reporting(fillPercent: 95)->create(['name' => 'Market Street']);
        app(AlertEngine::class)->run();

        Http::assertSent(fn ($request) => str_contains($request->url(), 'exp.host') && $request[0]['title'] === 'Bin full: Market Street');
        $this->assertSame(['ExponentPushToken[abc]'], PushToken::pluck('token')->all(), 'Unregistered phones are forgotten');
    }

    public function test_push_tokens_must_be_expo_tokens(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.devices.push-token.store'), ['token' => 'not-a-token'])->assertUnprocessable();
    }

    public function test_rounds_use_road_distances_and_eta_when_osrm_is_configured(): void
    {
        config(['services.osrm.url' => 'http://osrm.test']);
        Http::fake(['osrm.test/*' => Http::response([
            'code' => 'Ok',
            'routes' => [[
                'distance' => 1500.4,
                'duration' => 240.2,
                'legs' => [['distance' => 900, 'duration' => 150], ['distance' => 600, 'duration' => 90]],
                'geometry' => ['coordinates' => [[85.300, 27.700], [85.301, 27.705], [85.300, 27.710]]],
            ]],
        ])]);
        Settings::set(['route_fill_threshold' => 75]);
        Bin::factory()->reporting(fillPercent: 90)->create(['latitude' => 27.705, 'longitude' => 85.300]);
        Bin::factory()->reporting(fillPercent: 90)->create(['latitude' => 27.710, 'longitude' => 85.300]);
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->getJson(route('api.v1.round', ['latitude' => 27.700, 'longitude' => 85.300]))
            ->assertOk()
            ->assertJsonPath('road.metres', 1500)
            ->assertJsonPath('road.geometry.1', [27.705, 85.301])
            ->assertJsonPath('stops.0.road_leg_metres', 900)
            ->assertJsonPath('stops.1.eta_seconds', 240);
    }

    public function test_rounds_fall_back_to_straight_lines_when_osrm_is_down(): void
    {
        config(['services.osrm.url' => 'http://osrm.test']);
        Http::fake(['osrm.test/*' => Http::response('down', 503)]);
        Settings::set(['route_fill_threshold' => 75]);
        Bin::factory()->reporting(fillPercent: 90)->create(['latitude' => 27.705, 'longitude' => 85.300]);
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->getJson(route('api.v1.round', ['latitude' => 27.700, 'longitude' => 85.300]))
            ->assertOk()
            ->assertJsonPath('road', null)
            ->assertJsonCount(1, 'stops');
    }

    public function test_admin_sees_shift_history_with_the_driven_track(): void
    {
        [$driver, $shift] = $this->driverOnShift();
        $this->postJson(route('api.v1.shift.positions'), ['positions' => [
            ['latitude' => 27.700, 'longitude' => 85.300, 'recorded_at' => $this->at(1), 'accuracy' => 5],
            ['latitude' => 27.701, 'longitude' => 85.300, 'recorded_at' => $this->at(20), 'accuracy' => 5],
        ]]);

        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)->get(route('shifts.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Shifts', shouldExist: false)->where('shifts.data.0.driver', $driver->name)->missing('selected'));
        $this->actingAs($admin)->get(route('shifts.show', $shift))
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Shifts/Show', shouldExist: false)->has('track', 2));

        // The side panel loads the same details on the list, only when asked for.
        config(['inertia.testing.ensure_pages_exist' => false]);
        $this->actingAs($admin)
            ->get(route('shifts.index', ['shift' => $shift->id]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->missing('selected')
                ->reloadOnly('selected', fn (AssertableInertia $reload) => $reload->where('selected.shift.id', $shift->id)->has('selected.track', 2)));
    }
}
