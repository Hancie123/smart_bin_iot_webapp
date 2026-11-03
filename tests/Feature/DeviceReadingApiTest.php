<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinReading;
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

    public function test_a_device_posts_a_reading_with_its_own_token(): void
    {
        $bin = Bin::factory()->create(['depth_cm' => 100, 'home_latitude' => null, 'home_longitude' => null]);
        $token = $bin->issueDeviceToken();

        $this->withToken($token)
            ->postJson('/api/v1/device/readings', ['distance_cm' => 25, 'temp' => 29.5, 'lat' => 27.7172, 'lng' => 85.324, 'battery' => 80])
            ->assertCreated()
            ->assertJsonPath('code', $bin->code)
            ->assertJsonPath('fill_percent', 75);

        $bin->refresh();
        $this->assertSame(75, $bin->fill_percent);
        $this->assertSame(29.5, $bin->temperature);
        $this->assertSame(80, $bin->battery);
        $this->assertSame(27.7172, $bin->home_latitude);
        $this->assertNotNull($bin->last_seen_at);
        $this->assertSame(1, BinReading::count());
        $this->assertNotNull(ListenerStatus::status()['lastMessageAt']);
    }

    public function test_a_missing_or_wrong_token_is_rejected(): void
    {
        Bin::factory()->create()->issueDeviceToken();

        $this->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertUnauthorized();
        $this->withToken('not-a-device-token')->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertUnauthorized();

        $this->assertSame(0, BinReading::count());
    }

    public function test_a_new_token_replaces_the_old_one_and_only_its_hash_is_stored(): void
    {
        $bin = Bin::factory()->create();
        $old = $bin->issueDeviceToken();
        $new = $bin->issueDeviceToken();

        $this->assertSame(hash('sha256', $new), $bin->fresh()->device_token);
        $this->assertArrayNotHasKey('device_token', $bin->fresh()->toArray());
        $this->withToken($old)->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertUnauthorized();
        $this->withToken($new)->postJson('/api/v1/device/readings', ['distance_cm' => 25])->assertCreated();
    }

    public function test_a_payload_with_nothing_to_store_is_rejected(): void
    {
        $token = Bin::factory()->create()->issueDeviceToken();

        $this->withToken($token)->postJson('/api/v1/device/readings', ['note' => 'hello'])->assertUnprocessable();

        $this->assertSame(0, BinReading::count());
    }

    public function test_the_token_command_issues_a_token_for_a_known_bin_only(): void
    {
        $bin = Bin::factory()->create(['code' => 'BIN-001']);

        $this->artisan('smart_bin:device-token', ['code' => 'BIN-001'])->assertSuccessful();
        $this->assertNotNull($bin->fresh()->device_token);

        $this->artisan('smart_bin:device-token', ['code' => 'BIN-404'])->assertFailed();
    }

    public function test_adding_a_bin_issues_a_token_that_is_shown_once(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->post(route('bins.store'), ['code' => 'BIN-002', 'name' => 'Market bin', 'depth_cm' => 100])
            ->assertSessionHas('deviceToken', fn (array $flash) => $flash['code'] === 'BIN-002' && strlen($flash['token']) === 48);

        $token = session('deviceToken')['token'];
        $this->withToken($token)->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();
        $this->assertSame(60, Bin::firstWhere('code', 'BIN-002')->fill_percent);
    }

    public function test_an_admin_can_replace_a_bin_token_and_others_cannot(): void
    {
        $bin = Bin::factory()->create();
        $old = $bin->issueDeviceToken();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))
            ->post(route('bins.device-token', $bin))
            ->assertForbidden();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->post(route('bins.device-token', $bin))
            ->assertSessionHas('deviceToken');

        $this->withToken($old)->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertUnauthorized();
        $this->withToken(session('deviceToken')['token'])->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();
    }

    public function test_a_check_in_without_sensor_values_saves_the_device_but_is_not_a_reading(): void
    {
        $bin = Bin::factory()->create();
        $token = $bin->issueDeviceToken();

        $this->withToken($token)
            ->postJson('/api/v1/device/readings', ['device' => ['name' => 'smartbin', 'model' => 'Raspberry Pi 5', 'version' => '1.1', 'sensors' => ['distance']]])
            ->assertAccepted();

        $bin->refresh();
        $this->assertSame('smartbin', $bin->device_name);
        $this->assertSame('Raspberry Pi 5', $bin->device_model);
        $this->assertSame(['distance'], $bin->device_sensors);
        $this->assertSame('https', $bin->device_transport);
        $this->assertSame('127.0.0.1', $bin->device_ip);
        $this->assertNotNull($bin->device_seen_at);
        $this->assertNull($bin->last_seen_at, 'A check-in never marks the bin as reporting');
        $this->assertSame(0, BinReading::count());
    }

    public function test_sensor_statuses_show_which_fitted_sensors_are_sending(): void
    {
        $bin = Bin::factory()->create();
        $token = $bin->issueDeviceToken();

        $this->withToken($token)
            ->postJson('/api/v1/device/readings', ['distance_cm' => 40, 'battery' => 90, 'device' => ['sensors' => ['distance', 'temperature', 'battery', 'laser-cannon']]])
            ->assertCreated();

        $this->assertSame(['distance', 'temperature', 'battery'], $bin->fresh()->device_sensors, 'Unknown sensor names are dropped');
        $this->assertSame([
            'distance' => 'reporting',
            'temperature' => 'silent',
            'gas' => 'not_fitted',
            'gps' => 'not_fitted',
            'tilt' => 'not_fitted',
            'battery' => 'reporting',
        ], array_column($bin->fresh()->sensorStatuses(), 'status', 'key'));
    }

    public function test_a_device_that_never_lists_its_sensors_shows_unknown_for_silent_ones(): void
    {
        $bin = Bin::factory()->create();
        $this->withToken($bin->issueDeviceToken())->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertCreated();

        $statuses = array_column($bin->fresh()->sensorStatuses(), 'status', 'key');
        $this->assertSame('reporting', $statuses['distance']);
        $this->assertSame('unknown', $statuses['temperature']);
    }

    public function test_rejected_attempts_are_listed_for_admins_without_the_token(): void
    {
        $this->withToken('old-token-from-a-reflashed-sensor')->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertUnauthorized();
        $this->postJson('/api/v1/device/readings', ['distance_cm' => 40])->assertUnauthorized();

        $rejected = RejectedDevices::all();
        $this->assertCount(1, $rejected);
        $this->assertSame('127.0.0.1', $rejected[0]['ip']);
        $this->assertSame(2, $rejected[0]['attempts']);
        $this->assertStringNotContainsString('old-token', json_encode($rejected));

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->get(route('bins.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('rejectedDevices', 1));

        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))
            ->get(route('bins.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('rejectedDevices', 0));
    }

    public function test_the_bin_page_shows_its_device_and_sensors(): void
    {
        $bin = Bin::factory()->create();
        $this->withToken($bin->issueDeviceToken())
            ->postJson('/api/v1/device/readings', ['distance_cm' => 40, 'device' => ['name' => 'smartbin', 'sensors' => ['distance']]])
            ->assertCreated();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->get(route('bins.show', $bin))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('bin.device.name', 'smartbin')
                ->where('bin.device.transport', 'https')
                ->where('sensors.0', ['key' => 'distance', 'status' => 'reporting']));
    }

    public function test_the_devices_page_shows_each_device_online_offline_or_never_connected(): void
    {
        $online = Bin::factory()->create(['name' => 'A online']);
        $offline = Bin::factory()->create(['name' => 'B offline']);
        Bin::factory()->create(['name' => 'C never']);

        $this->withToken($offline->issueDeviceToken())->postJson('/api/v1/device/readings', ['device' => ['name' => 'old-pi']])->assertAccepted();
        $this->travel((int) Settings::get('bin_offline_minutes') + 1)->minutes();
        $this->withToken($online->issueDeviceToken())->postJson('/api/v1/device/readings', ['device' => ['name' => 'smartbin']])->assertAccepted();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->get(route('devices.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Devices', shouldExist: false)
                ->where('devices.0.status', 'online')
                ->where('devices.0.name', 'smartbin')
                ->where('devices.1.status', 'offline')
                ->where('devices.2.status', 'never'));
    }

    public function test_only_admins_can_open_the_devices_page(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))->get(route('devices.index'))->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => User::ROLE_DRIVER]))->get(route('devices.index'))->assertForbidden();
    }

    public function test_the_collector_counts_as_online_when_bins_report_over_https_only(): void
    {
        config(['mqtt-client.connections.default.host' => null]);
        $this->assertTrue(ListenerStatus::status()['online']);

        config(['mqtt-client.connections.default.host' => 'broker.example.com']);
        $this->assertFalse(ListenerStatus::status()['online']);
    }
}
