<?php

namespace Tests\Feature;

use App\Models\Bin;
use App\Models\User;
use App\Models\Zone;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class AccessHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_sign_in_attempts_are_limited_per_account_and_address(): void
    {
        User::factory()->create(['email' => 'driver@example.com']);

        foreach (range(1, 5) as $attempt) {
            $this->post('/login', ['email' => 'driver@example.com', 'password' => 'wrong'])->assertSessionHasErrors('email');
        }

        $this->post('/login', ['email' => 'driver@example.com', 'password' => 'wrong'])->assertTooManyRequests();
        $this->post('/login', ['email' => 'someone@example.com', 'password' => 'wrong'])->assertSessionHasErrors('email');
    }

    public function test_a_driver_can_only_mark_bins_in_their_own_zone_emptied(): void
    {
        $zone = Zone::factory()->create();
        $driver = User::factory()->create(['role' => User::ROLE_DRIVER, 'zone_id' => $zone->id]);
        $theirs = Bin::factory()->create(['zone_id' => $zone->id]);
        $elsewhere = Bin::factory()->create(['zone_id' => Zone::factory()->create()->id]);

        $this->actingAs($driver)->post(route('bins.collections.store', $elsewhere))->assertForbidden();
        $this->actingAs($driver)->post(route('bins.collections.store', $theirs))->assertSessionHasNoErrors();
    }

    public function test_family_members_cannot_export_and_drivers_cannot_export_readings(): void
    {
        $range = ['from' => now()->subDay()->toDateString(), 'to' => now()->toDateString()];

        $this->actingAs(User::factory()->create(['role' => User::ROLE_FAMILY]))->get(route('export.index'))->assertForbidden();

        $driver = User::factory()->create(['role' => User::ROLE_DRIVER]);
        $this->actingAs($driver)
            ->get(route('export.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('datasets.0.key', 'alerts')->has('datasets', 2)->missing('counts.bin_readings'));
        $this->actingAs($driver)->get(route('export.download', ['dataset' => 'bin_readings', ...$range]))->assertSessionHasErrors('dataset');
        $this->actingAs($driver)->get(route('export.download', ['dataset' => 'collections', ...$range]))->assertOk();
    }

    public function test_a_telegram_failure_never_shows_the_bot_token(): void
    {
        Settings::set(['telegram_bot_token' => '123456:SECRET-token', 'telegram_chat_id' => '-100']);
        Http::fake(fn () => throw new ConnectionException('cURL error 28: timed out for https://api.telegram.org/bot123456:SECRET-token/sendMessage'));

        $response = $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]))->post(route('settings.test'));

        $response->assertSessionHasErrors('notifications');
        $error = session('errors')->first('notifications');
        $this->assertStringNotContainsString('SECRET-token', $error);
        $this->assertStringContainsString('[bot token]', $error);
    }
}
