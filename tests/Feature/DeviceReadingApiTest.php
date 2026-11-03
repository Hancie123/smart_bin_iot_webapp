<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\BinReading;
use App\Support\ListenerStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

    public function test_the_collector_counts_as_online_when_bins_report_over_https_only(): void
    {
        config(['mqtt-client.connections.default.host' => null]);
        $this->assertTrue(ListenerStatus::status()['online']);

        config(['mqtt-client.connections.default.host' => 'broker.example.com']);
        $this->assertFalse(ListenerStatus::status()['online']);
    }
}
