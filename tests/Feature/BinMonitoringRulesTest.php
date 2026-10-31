<?php

namespace Tests\Feature;

use App\Console\Commands\MqttListen;
use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinReading;
use App\Models\User;
use App\Models\Zone;
use App\Notifications\AlertRaisedNotification;
use App\Notifications\Channels\TelegramChannel;
use App\Support\AlertEngine;
use App\Support\DailySummary;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class BinMonitoringRulesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    /**
     * @return list<string>
     */
    protected function openRules(Bin $bin): array
    {
        app(AlertEngine::class)->run();

        return Alert::open()->where('bin_id', $bin->id)->orderBy('rule')->pluck('rule')->all();
    }

    public function test_device_health_is_parsed_from_the_payload(): void
    {
        $reading = MqttListen::binReading(['batt' => 15.6, 'rssi' => -91, 'tamper' => 'true'], 100);

        $this->assertSame(['battery' => 16, 'rssi' => -91, 'tilted' => true], $reading);
        $this->assertSame(['tilted' => false], MqttListen::binReading(['tilt' => 0], 100));
    }

    public function test_organic_bins_have_their_own_odour_thresholds(): void
    {
        Settings::set(['odour_moderate_ppm' => 600, 'odour_strong_ppm' => 1000, 'organic_odour_moderate_ppm' => 400, 'organic_odour_strong_ppm' => 700]);

        $this->assertSame(Bin::ODOUR_FRESH, Bin::odourLevel(450, 20, Bin::WASTE_GENERAL));
        $this->assertSame(Bin::ODOUR_MODERATE, Bin::odourLevel(450, 20, Bin::WASTE_ORGANIC));
        $this->assertSame(Bin::ODOUR_STRONG, Bin::odourLevel(750, 20, Bin::WASTE_ORGANIC));
    }

    public function test_rubbish_left_for_days_smells_worse_than_the_same_reading_in_a_fresh_bin(): void
    {
        Settings::set(['organic_odour_moderate_ppm' => 400, 'organic_odour_strong_ppm' => 700, 'odour_hot_temperature' => 30, 'odour_stale_hours' => 48]);

        $fresh = Bin::odour(500, 28, Bin::WASTE_ORGANIC, hoursSinceEmptied: 2);
        $stale = Bin::odour(500, 28, Bin::WASTE_ORGANIC, hoursSinceEmptied: 50);
        $staleGeneral = Bin::odour(500, 28, Bin::WASTE_GENERAL, hoursSinceEmptied: 50);

        $this->assertSame(Bin::ODOUR_MODERATE, $fresh['level']);
        $this->assertSame(Bin::ODOUR_STRONG, $stale['level']);
        $this->assertGreaterThan($fresh['score'], $stale['score']);
        $this->assertGreaterThan($staleGeneral['score'], $stale['score'], 'Age counts for more in organic waste');
        $this->assertSame(Bin::ODOUR_FRESH, Bin::odourLevel(300, 40, Bin::WASTE_ORGANIC, 100), 'Heat and age alone are not an odour');
    }

    public function test_a_sharp_temperature_rise_with_a_gas_spike_is_a_fire_risk_not_an_odour(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 50, gasPpm: 900, temperature: 48)->create();
        BinReading::factory()->for($bin)->create(['time' => now()->subMinutes(20), 'temperature' => 26, 'gas_ppm' => 300]);

        $this->assertSame(['bin_fire'], $this->openRules($bin));

        $alert = Alert::where('rule', 'bin_fire')->first();
        $this->assertSame(Alert::SEVERITY_CRITICAL, $alert->severity);
        $this->assertStringContainsString('up 22°C in 30 minutes', $alert->message);
    }

    public function test_heat_without_a_gas_spike_is_no_fire_risk(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 50, gasPpm: 320, temperature: 48)->create();
        BinReading::factory()->for($bin)->create(['time' => now()->subMinutes(20), 'temperature' => 26, 'gas_ppm' => 300]);

        $this->assertSame([], $this->openRules($bin));
    }

    public function test_low_battery_a_knocked_over_bin_and_a_moved_bin_each_raise_an_alert(): void
    {
        Settings::set(['battery_low_percent' => 20, 'bin_moved_metres' => 50]);
        $bin = Bin::factory()->reporting(fillPercent: 30)->create([
            'battery' => 12,
            'tilted' => true,
            'home_latitude' => 27.7000,
            'home_longitude' => 85.3000,
            // About 220 m north of home.
            'latitude' => 27.7020,
            'longitude' => 85.3000,
        ]);

        $this->assertSame(['bin_battery_low', 'bin_moved', 'bin_tilted'], $this->openRules($bin));
    }

    public function test_accepting_the_new_position_clears_the_moved_alert(): void
    {
        $bin = Bin::factory()->reporting()->create(['home_latitude' => 27.70, 'home_longitude' => 85.30, 'latitude' => 27.71, 'longitude' => 85.30]);
        $this->assertSame(['bin_moved'], $this->openRules($bin));

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->put(route('bins.rehome', $bin))
            ->assertSessionHasNoErrors();

        $this->assertSame([], $this->openRules($bin));
    }

    public function test_a_bin_filling_fast_raises_a_full_soon_warning(): void
    {
        Settings::set(['bin_full_percent' => 90, 'forecast_alert_hours' => 12]);
        $bin = Bin::factory()->reporting(fillPercent: 70)->create();
        foreach (range(6, 0) as $hoursAgo) {
            BinReading::factory()->for($bin)->create(['time' => now()->subHours($hoursAgo), 'fill_percent' => 70 - 5 * $hoursAgo, 'gas_ppm' => 300, 'temperature' => 22]);
        }

        $this->assertSame(['bin_filling'], $this->openRules($bin));
        $this->assertStringContainsString('filling at 5% an hour', Alert::where('rule', 'bin_filling')->value('message'));
    }

    public function test_an_alert_resolved_by_hand_stays_quiet_until_its_condition_clears(): void
    {
        $bin = Bin::factory()->reporting(fillPercent: 95)->create();
        app(AlertEngine::class)->run();
        $alert = Alert::where('rule', 'bin_full')->firstOrFail();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_DRIVER]))
            ->post(route('alerts.resolve', $alert))
            ->assertSessionHasNoErrors();

        $this->assertSame([], $this->openRules($bin), 'Still full, but not raised again');
        $this->assertSame(1, Alert::where('rule', 'bin_full')->count());

        $bin->update(['fill_percent' => 10]);
        $this->assertSame([], $this->openRules($bin));
        $this->assertNotNull($alert->fresh()->condition_cleared_at);

        $bin->update(['fill_percent' => 96]);
        $this->assertSame(['bin_full'], $this->openRules($bin), 'Full again after being emptied is a new alert');
        $this->assertSame(2, Alert::where('rule', 'bin_full')->count());
    }

    public function test_a_zone_alert_goes_to_the_zone_team_as_well_as_the_main_recipients(): void
    {
        Notification::fake();
        Settings::set(['notify_emails' => ['office@example.com'], 'telegram_bot_token' => '123:abc', 'telegram_chat_id' => '-100']);
        $zone = Zone::factory()->create(['notify_emails' => ['ward5@example.com'], 'telegram_chat_id' => '-555']);
        Bin::factory()->reporting(fillPercent: 95)->create(['zone_id' => $zone->id]);

        app(AlertEngine::class)->run();

        Notification::assertSentOnDemand(AlertRaisedNotification::class, function ($notification, $channels, AnonymousNotifiable $notifiable) {
            return $notifiable->routes['mail'] === ['office@example.com', 'ward5@example.com']
                && $notifiable->routes[TelegramChannel::class] === ['-100', '-555'];
        });
    }

    public function test_alerts_can_be_filtered_by_zone(): void
    {
        $zone = Zone::factory()->create();
        Bin::factory()->reporting(fillPercent: 95)->create(['zone_id' => $zone->id]);
        Bin::factory()->reporting(fillPercent: 95)->create();
        app(AlertEngine::class)->run();

        $this->actingAs(User::factory()->create(['role' => User::ROLE_FAMILY]))
            ->get(route('alerts.index', ['zone' => $zone->id]))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('alerts.data', 1));
    }

    public function test_admin_can_manage_zones_and_put_a_bin_in_one(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $bin = Bin::factory()->create();

        $this->actingAs($admin)
            ->post(route('zones.store'), ['name' => 'Market area', 'notify_emails' => ['market@example.com'], 'telegram_chat_id' => ''])
            ->assertSessionHasNoErrors();
        $zone = Zone::where('name', 'Market area')->firstOrFail();

        $this->put(route('bins.update', $bin), [...$bin->only('code', 'name', 'address', 'latitude', 'longitude', 'depth_cm'), 'zone_id' => $zone->id, 'waste_type' => Bin::WASTE_RECYCLING])
            ->assertSessionHasNoErrors();

        $this->assertSame($zone->id, $bin->fresh()->zone_id);
        $this->assertSame(Bin::WASTE_RECYCLING, $bin->fresh()->waste_type);
        $this->assertSame(['market@example.com'], $zone->notify_emails);

        $this->delete(route('zones.destroy', $zone))->assertSessionHasNoErrors();
        $this->assertNull($bin->fresh()->zone_id);
    }

    public function test_only_admins_manage_zones(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_DRIVER]))
            ->post(route('zones.store'), ['name' => 'Campus'])
            ->assertForbidden();
    }

    public function test_the_daily_summary_compares_zones(): void
    {
        $ward = Zone::factory()->create(['name' => 'Ward 5']);
        $bin = Bin::factory()->create(['zone_id' => $ward->id]);
        Bin::factory()->create();
        BinReading::factory()->for($bin)->create(['time' => now()->subDay()->setHour(10), 'fill_percent' => 95]);

        $summary = app(DailySummary::class)->for(now()->subDay()->toImmutable());

        $this->assertSame(['Ward 5', null], array_column($summary['zones'], 'name'));
        $this->assertSame(1, $summary['zones'][0]['reachedFull']);
        $this->assertSame(95, $summary['zones'][0]['averagePeakFill']);
    }
}
