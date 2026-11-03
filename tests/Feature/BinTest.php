<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use App\Models\User;
use App\Support\AlertEngine;
use App\Support\BinIngest;
use App\Support\DailySummary;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class BinTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    /**
     * @return array<string, array{float, int, int}>
     */
    public static function distances(): array
    {
        return [
            'empty bin reads its depth' => [100, 100, 0],
            'half full' => [50, 100, 50],
            'rubbish at the sensor' => [0, 100, 100],
            'reading past the bottom clamps to empty' => [130, 100, 0],
            'deeper bin' => [30, 120, 75],
        ];
    }

    #[DataProvider('distances')]
    public function test_fill_percent_comes_from_distance_and_depth(float $distance, int $depth, int $expected): void
    {
        $this->assertSame($expected, Bin::fillFromDistance($distance, $depth));
    }

    public function test_fill_level_follows_the_configured_thresholds(): void
    {
        Settings::set(['bin_nearly_full_percent' => 70, 'bin_full_percent' => 85]);

        $this->assertNull(Bin::fillLevel(null));
        $this->assertSame(Bin::FILL_OK, Bin::fillLevel(69));
        $this->assertSame(Bin::FILL_NEARLY_FULL, Bin::fillLevel(70));
        $this->assertSame(Bin::FILL_FULL, Bin::fillLevel(85));
    }

    public function test_odour_level_uses_gas_and_heat_raises_moderate_to_strong(): void
    {
        Settings::set(['odour_moderate_ppm' => 600, 'odour_strong_ppm' => 1000, 'odour_hot_temperature' => 30]);

        $this->assertNull(Bin::odourLevel(null, 40));
        $this->assertSame(Bin::ODOUR_FRESH, Bin::odourLevel(400, 40), 'Heat alone is not an odour');
        $this->assertSame(Bin::ODOUR_MODERATE, Bin::odourLevel(700, 25));
        $this->assertSame(Bin::ODOUR_STRONG, Bin::odourLevel(700, 31));
        $this->assertSame(Bin::ODOUR_STRONG, Bin::odourLevel(1200, null));
    }

    public function test_bin_payload_is_parsed_with_common_key_spellings(): void
    {
        $reading = BinIngest::reading(['distance' => '25', 'latitude' => 27.7172, 'lon' => 85.324, 'temp' => 29.5, 'gas_ppm' => 412], 100);

        $this->assertSame([
            'distance_cm' => 25.0,
            'fill_percent' => 75,
            'latitude' => 27.7172,
            'longitude' => 85.324,
            'temperature' => 29.5,
            'gas_ppm' => 412.0,
        ], $reading);
    }

    public function test_bin_payload_ignores_a_gps_without_a_fix_and_missing_fields(): void
    {
        $this->assertSame(['gas_ppm' => 300.0], BinIngest::reading(['lat' => 0, 'lng' => 0, 'gas' => 300], 100));
        $this->assertSame([], BinIngest::reading(['lat' => 95, 'lng' => 10, 'note' => 'hello'], 100));
    }

    public function test_every_signed_in_user_can_see_the_bin_list(): void
    {
        Bin::factory()->reporting(fillPercent: 95, gasPpm: 1200)->create(['name' => 'Market Street']);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))
            ->get(route('bins.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Bins', shouldExist: false)
                ->has('bins', 1)
                ->where('bins.0.name', 'Market Street')
                ->where('bins.0.fillLevel', Bin::FILL_FULL)
                ->where('bins.0.odourLevel', Bin::ODOUR_STRONG)
                ->where('bins.0.online', true));
    }

    public function test_bin_history_averages_readings_into_five_minute_buckets(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-02 12:00:00', 'UTC'));
        $bin = Bin::factory()->create();
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 10:01:00', 'fill_percent' => 40]);
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 10:04:00', 'fill_percent' => 60]);
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 10:06:00', 'fill_percent' => 70]);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))
            ->get(route('bins.show', $bin))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Bins/Show', shouldExist: false)
                ->has('history', 2)
                ->where('history.0.t', '2026-11-02T10:00:00Z')
                ->where('history.0.fill', 50)
                ->where('history.1.t', '2026-11-02T10:05:00Z')
                ->where('history.1.fill', 70));
    }

    public function test_the_last_hour_keeps_every_five_second_reading(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-02 12:00:00', 'UTC'));
        $bin = Bin::factory()->create();
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 10:59:00', 'temperature' => 20]);
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 11:30:00', 'temperature' => 22]);
        BinReading::factory()->for($bin)->create(['time' => '2026-11-02 11:30:05', 'temperature' => 23]);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_VIEWER]))
            ->get(route('bins.show', ['bin' => $bin, 'range' => '1h']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('range', '1h')
                ->has('history', 2)
                ->where('history.0.t', '2026-11-02T11:30:00Z')
                ->where('history.1.t', '2026-11-02T11:30:05Z')
                ->where('history.1.temperature', 23));
    }

    public function test_admin_can_add_a_bin(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->post(route('bins.store'), [
                'code' => 'BIN-001',
                'name' => 'Market Street',
                'address' => '12 Market Street',
                'depth_cm' => 120,
                'latitude' => 27.7172,
                'longitude' => 85.324,
            ])
            ->assertSessionHasNoErrors()
            ->assertRedirect();

        $this->assertDatabaseHas('bins', ['code' => 'BIN-001', 'name' => 'Market Street', 'depth_cm' => 120]);
    }

    public function test_bin_code_must_be_safe_to_use_in_an_mqtt_topic(): void
    {
        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->post(route('bins.store'), ['code' => 'bin/1 #', 'name' => 'Bad', 'depth_cm' => 100])
            ->assertSessionHasErrors('code');
    }

    public function test_changing_the_depth_recalculates_the_fill_level(): void
    {
        $bin = Bin::factory()->create(['depth_cm' => 100, 'distance_cm' => 40, 'fill_percent' => 60]);

        $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))
            ->put(route('bins.update', $bin), [...$bin->only('code', 'name', 'address', 'latitude', 'longitude'), 'depth_cm' => 200])
            ->assertSessionHasNoErrors();

        $this->assertSame(80, $bin->fresh()->fill_percent);
    }

    public function test_only_admins_can_change_bins(): void
    {
        $bin = Bin::factory()->create();
        $this->actingAs(User::factory()->create(['role' => User::ROLE_DRIVER]));

        $this->post(route('bins.store'), ['code' => 'BIN-9', 'name' => 'X', 'depth_cm' => 100])->assertForbidden();
        $this->delete(route('bins.destroy', $bin))->assertForbidden();
        $this->assertModelExists($bin);
    }

    public function test_daily_summary_counts_emptying_from_the_collection_log_and_bins_that_reached_full(): void
    {
        $bin = Bin::factory()->create(['name' => 'Market Street']);
        $day = now()->subDay()->startOfDay();

        foreach ([[8, 40], [10, 95], [11, 10], [15, 60], [16, 20]] as [$hour, $fill]) {
            BinReading::factory()->for($bin)->create(['time' => $day->copy()->setHour($hour), 'fill_percent' => $fill, 'gas_ppm' => 300]);
        }
        foreach ([11, 16] as $hour) {
            BinCollection::factory()->for($bin)->create(['collected_at' => $day->copy()->setHour($hour)]);
        }
        BinCollection::factory()->for($bin)->create(['collected_at' => $day->copy()->addDay()->setHour(9)]);

        $summary = app(DailySummary::class)->for($day->toImmutable());

        $this->assertSame(['bins' => 1, 'reporting' => 1, 'reachedFull' => 1, 'emptied' => 2, 'strongOdour' => 0], $summary['totals']);
        $this->assertSame(95, $summary['bins'][0]['maxFill']);
        $this->assertSame(20, $summary['bins'][0]['lastFill']);
    }

    public function test_alerts_are_raised_for_full_smelly_and_offline_bins_and_resolve_when_cleared(): void
    {
        $full = Bin::factory()->reporting(fillPercent: 95)->create();
        $smelly = Bin::factory()->reporting(fillPercent: 20, gasPpm: 1500)->create();
        $offline = Bin::factory()->create(['last_seen_at' => now()->subDay()]);

        app(AlertEngine::class)->run();

        $this->assertEqualsCanonicalizing(
            ["bin_full:{$full->id}", "bin_odour:{$smelly->id}", "bin_offline:{$offline->id}"],
            Alert::open()->where('rule', 'like', 'bin_%')->pluck('dedupe_key')->all(),
        );

        $full->update(['fill_percent' => 5, 'last_seen_at' => now()]);
        app(AlertEngine::class)->run();

        $this->assertNotNull(Alert::where('dedupe_key', "bin_full:{$full->id}")->value('resolved_at'));
    }
}
