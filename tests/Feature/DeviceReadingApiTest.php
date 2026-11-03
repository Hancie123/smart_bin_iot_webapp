<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinReading;
use App\Models\Device;
use App\Models\User;
use App\Support\ListenerStatus;
use App\Support\RejectedDevices;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class DeviceReadingApiTest extends TestCase
{
    use RefreshDatabase;

    protected const KEY = 'test-enrollment-key';

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.devices.enrollment_key' => self::KEY]);
    }

    /**
     * A device in the given bin (or none), with a fresh token.
     *
     * @return array{0: Device, 1: string}
     */
    protected function deviceWithToken(?Bin $bin = null): array
    {
        $device = Device::factory()->create(['bin_id' => $bin?->id]);

        return [$device, $device->issueToken()];
    }

    protected function admin(): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN]);
    }

    public function test_a_new_device_registers_itself_and_waits_for_a_bin(): void
    {
        $response = $this->withHeader('X-Enrollment-Key', self::KEY)
            ->postJson('/api/v1/devices/register', ['uid' => '10000000abcdef01', 'device' => ['name' => 'smartbin', 'model' => 'Raspberry Pi 5', 'sensors' => ['temperature']]])
            ->assertCreated();

        $device = Device::sole();
        $this->assertSame('smartbin', $device->name);
        $this->assertSame(['temperature'], $device->sensors);
        $this->assertNull($device->bin_id);
        $this->assertSame(hash('sha256', $response->json('token')), $device->token, 'Only the hash is stored');

        $this->withToken($response->json('token'))
            ->postJson('/api/v1/device/readings', ['temperature' => 22.5])
            ->assertAccepted();
        $this->assertSame(0, BinReading::count(), 'An unassigned device only checks in');
    }

    public function test_registration_needs_the_enrollment_key_and_is_off_without_one(): void
    {
        $this->withHeader('X-Enrollment-Key', 'wrong')->postJson('/api/v1/devices/register', ['uid' => 'abc'])->assertForbidden();
        $this->postJson('/api/v1/devices/register', ['uid' => 'abc'])->assertForbidden();

        config(['services.devices.enrollment_key' => null]);
        $this->withHeader('X-Enrollment-Key', '')->postJson('/api/v1/devices/register', ['uid' => 'abc'])->assertForbidden();

        $this->assertSame(0, Device::count());
    }

    public function test_a_registered_device_cannot_be_taken_over_by_registering_again(): void
    {
        Device::factory()->create(['uid' => '10000000abcdef01']);

        $this->withHeader('X-Enrollment-Key', self::KEY)
            ->postJson('/api/v1/devices/register', ['uid' => '10000000abcdef01'])
            ->assertConflict();

        $this->assertSame(1, Device::count());
    }

    public function test_choosing_a_device_when_adding_a_bin_sends_its_readings_there(): void
    {
        [$device, $token] = $this->deviceWithToken();

        $this->actingAs($this->admin())
            ->post(route('bins.store'), ['code' => 'BIN-002', 'name' => 'Market bin', 'depth_cm' => 100, 'device_id' => $device->id])
            ->assertSessionHas('success');

        $bin = Bin::firstWhere('code', 'BIN-002');
        $this->assertSame($bin->id, $device->fresh()->bin_id);

        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();
        $this->assertSame(60, $bin->fresh()->fill_percent);
    }

    public function test_a_device_moves_to_another_bin_without_touching_it(): void
    {
        $market = Bin::factory()->create(['name' => 'Market']);
        $station = Bin::factory()->create(['name' => 'Station']);
        [$device, $token] = $this->deviceWithToken($market);

        $this->actingAs($this->admin())->put(route('devices.bin', $device), ['bin_id' => $station->id])->assertSessionHas('success');
        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();

        $this->assertSame(0, $market->readings()->count());
        $this->assertSame(1, $station->readings()->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'device.assigned', 'description' => "Moved device {$device->name} from Market to Station"]);
    }

    public function test_a_bin_holds_one_device_so_the_previous_one_is_freed(): void
    {
        $bin = Bin::factory()->create();
        [$old] = $this->deviceWithToken($bin);
        [$new] = $this->deviceWithToken();

        $this->actingAs($this->admin())
            ->put(route('bins.update', $bin), ['code' => $bin->code, 'name' => $bin->name, 'depth_cm' => 100, 'device_id' => $new->id])
            ->assertSessionHas('success');

        $this->assertNull($old->fresh()->bin_id);
        $this->assertSame($bin->id, $new->fresh()->bin_id);
    }

    public function test_choosing_no_device_frees_the_bin_and_saving_other_fields_keeps_it(): void
    {
        $bin = Bin::factory()->create();
        [$device] = $this->deviceWithToken($bin);
        $fields = ['code' => $bin->code, 'name' => 'Renamed', 'depth_cm' => 100];

        $this->actingAs($this->admin())->put(route('bins.update', $bin), $fields);
        $this->assertSame($bin->id, $device->fresh()->bin_id, 'Leaving device_id out keeps the device');

        $this->put(route('bins.update', $bin), [...$fields, 'device_id' => null]);
        $this->assertNull($device->fresh()->bin_id);
    }

    public function test_a_device_token_issued_on_the_bin_page_works_for_hand_flashed_firmware(): void
    {
        $bin = Bin::factory()->create();

        $this->actingAs($this->admin())->post(route('bins.device-token', $bin))->assertSessionHas('deviceToken');

        $this->withToken(session('deviceToken')['token'])->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();
        $this->assertSame(60, $bin->fresh()->fill_percent);
    }

    public function test_a_new_token_replaces_the_old_one(): void
    {
        $bin = Bin::factory()->create();
        [$device, $old] = $this->deviceWithToken($bin);
        $new = $device->issueToken();

        $this->withToken($old)->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertUnauthorized();
        $this->withToken($new)->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertCreated();
        $this->assertArrayNotHasKey('token', $device->fresh()->toArray());
    }

    public function test_only_admins_can_replace_a_token_or_move_and_delete_devices(): void
    {
        $bin = Bin::factory()->create();
        [$device] = $this->deviceWithToken($bin);
        $viewer = User::factory()->create(['role' => User::ROLE_VIEWER]);

        $this->actingAs($viewer)->post(route('bins.device-token', $bin))->assertForbidden();
        $this->actingAs($viewer)->put(route('devices.bin', $device), ['bin_id' => null])->assertForbidden();
        $this->actingAs($viewer)->delete(route('devices.destroy', $device))->assertForbidden();
        $this->actingAs($viewer)->get(route('devices.index'))->assertForbidden();

        $this->assertSame($bin->id, $device->fresh()->bin_id);
    }

    public function test_a_deleted_device_is_refused_and_can_register_again(): void
    {
        [$device, $token] = $this->deviceWithToken(Bin::factory()->create());

        $this->actingAs($this->admin())->delete(route('devices.destroy', $device))->assertSessionHas('success');

        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertUnauthorized();
        $this->withHeader('X-Enrollment-Key', self::KEY)->postJson('/api/v1/devices/register', ['uid' => $device->uid])->assertCreated();
    }

    public function test_a_reading_updates_the_bin_and_the_device_details(): void
    {
        $bin = Bin::factory()->create(['depth_cm' => 100, 'home_latitude' => null, 'home_longitude' => null]);
        [$device, $token] = $this->deviceWithToken($bin);

        $this->withToken($token)
            ->postJson('/api/v1/device/readings', ['distance_cm' => 25, 'temp' => 29.5, 'lat' => 27.7172, 'lng' => 85.324, 'battery' => 80, 'device' => ['version' => '1.3', 'sensors' => ['distance', 'temperature', 'laser-cannon']]])
            ->assertCreated()
            ->assertJsonPath('fill_percent', 75);

        $bin->refresh();
        $this->assertSame(75, $bin->fill_percent);
        $this->assertSame(29.5, $bin->temperature);
        $this->assertSame(27.7172, $bin->home_latitude);
        $this->assertSame(80, BinReading::sole()->battery, 'Battery is kept in the reading history');

        $device->refresh();
        $this->assertSame('1.3', $device->version);
        $this->assertSame(['distance', 'temperature'], $device->sensors, 'Unknown sensor names are dropped');
        $this->assertSame('127.0.0.1', $device->ip);
        $this->assertNotNull(ListenerStatus::status()['lastMessageAt']);
    }

    public function test_a_check_in_without_sensor_values_is_not_a_reading(): void
    {
        $bin = Bin::factory()->create();
        [$device, $token] = $this->deviceWithToken($bin);
        $device->update(['seen_at' => null]);

        $this->withToken($token)->postJson('/api/v1/device/readings', ['device' => ['name' => 'smartbin']])->assertAccepted();

        $this->assertNotNull($device->fresh()->seen_at);
        $this->assertNull($bin->fresh()->last_seen_at, 'A check-in never marks the bin as reporting');
        $this->assertSame(0, BinReading::count());
    }

    public function test_a_payload_with_nothing_to_store_is_rejected(): void
    {
        [, $token] = $this->deviceWithToken(Bin::factory()->create());

        $this->withToken($token)->postJson('/api/v1/device/readings', ['note' => 'hello'])->assertUnprocessable();
    }

    public function test_sensor_statuses_show_which_fitted_sensors_are_sending(): void
    {
        $bin = Bin::factory()->create();
        [$device, $token] = $this->deviceWithToken($bin);
        $device->update(['sensors' => ['distance', 'temperature', 'battery']]);

        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 40, 'battery' => 90])->assertCreated();

        $this->assertSame([
            'distance' => 'reporting',
            'temperature' => 'silent',
            'gas' => 'not_fitted',
            'gps' => 'not_fitted',
            'tilt' => 'not_fitted',
            'battery' => 'reporting',
        ], array_column($bin->fresh()->sensorStatuses(), 'status', 'key'));
    }

    public function test_rejected_attempts_are_listed_for_admins_without_the_token(): void
    {
        $this->withToken('old-token-from-a-reflashed-sensor')->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertUnauthorized();
        $this->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertUnauthorized();

        $rejected = RejectedDevices::all();
        $this->assertSame(2, $rejected[0]['attempts']);
        $this->assertStringNotContainsString('old-token', json_encode($rejected));

        $this->actingAs($this->admin())
            ->get(route('devices.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('rejectedDevices', 1));
    }

    public function test_the_devices_page_shows_status_and_waiting_devices_first(): void
    {
        $bin = Bin::factory()->create();
        Device::factory()->create(['bin_id' => $bin->id, 'name' => 'old-pi', 'seen_at' => now()->subMinutes((int) Settings::get('bin_offline_minutes') + 1)]);
        Device::factory()->create(['name' => 'new-pi']);
        Bin::factory()->create();

        $this->actingAs($this->admin())
            ->get(route('devices.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Devices', shouldExist: false)
                ->where('devices.0.name', 'new-pi')
                ->where('devices.0.status', 'online')
                ->where('devices.0.bin', null)
                ->where('devices.1.status', 'offline')
                ->where('devices.1.bin.id', $bin->id)
                ->where('binsWithoutDevice', 1));
    }

    public function test_opening_a_device_loads_its_sensors_and_latest_readings_only_on_request(): void
    {
        // Pages live at Devices/Index.jsx; the reload assertion cannot be told so like component() can.
        config(['inertia.testing.ensure_pages_exist' => false]);
        $bin = Bin::factory()->create(['depth_cm' => 100]);
        [$device, $token] = $this->deviceWithToken($bin);
        $device->update(['sensors' => ['distance', 'temperature']]);
        $this->withToken($token)->postJson('/api/v1/device/readings', ['temperature' => 22.1])->assertCreated();
        $this->travel(5)->seconds();
        $this->withToken($token)->postJson('/api/v1/device/readings', ['temperature' => 22.4])->assertCreated();

        $this->actingAs($this->admin())
            ->get(route('devices.index', ['device' => $device->id]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->missing('selected')
                ->reloadOnly('selected', fn (AssertableInertia $reload) => $reload
                    ->where('selected.id', $device->id)
                    ->where('selected.bin.id', $bin->id)
                    ->where('selected.sensors.0.key', 'distance')
                    ->where('selected.sensors.0.status', 'silent')
                    ->where('selected.sensors.1.key', 'temperature')
                    ->where('selected.sensors.1.status', 'reporting')
                    ->where('selected.sensors.1.value', 22.4)
                    ->has('selected.readings', 2)
                    ->where('selected.readings.0.temperature', 22.4)));
    }

    public function test_the_bin_form_lists_devices_and_the_bin_page_shows_its_device(): void
    {
        $bin = Bin::factory()->create();
        [$device, $token] = $this->deviceWithToken($bin);
        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();

        $this->actingAs($this->admin())
            ->get(route('bins.show', $bin))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('bin.device.id', $device->id)
                ->where('devices.0.id', $device->id)
                ->where('sensors.0', ['key' => 'distance', 'status' => 'reporting']));
    }

    public function test_the_token_command_issues_a_token_for_a_known_bin_only(): void
    {
        $bin = Bin::factory()->create(['code' => 'BIN-001']);

        $this->artisan('smart_bin:device-token', ['code' => 'BIN-001'])->assertSuccessful();
        $this->assertNotNull($bin->fresh()->device->token);

        $this->artisan('smart_bin:device-token', ['code' => 'BIN-404'])->assertFailed();
    }

    public function test_the_collector_counts_as_online_when_bins_report_over_https_only(): void
    {
        config(['mqtt-client.connections.default.host' => null]);
        $this->assertTrue(ListenerStatus::status()['online']);

        config(['mqtt-client.connections.default.host' => 'broker.example.com']);
        $this->assertFalse(ListenerStatus::status()['online']);
    }
}
