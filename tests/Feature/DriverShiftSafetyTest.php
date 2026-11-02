<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\BinReport;
use App\Models\DriverMessage;
use App\Models\Incident;
use App\Models\PushToken;
use App\Models\Shift;
use App\Models\Truck;
use App\Models\User;
use App\Support\AlertEngine;
use App\Support\Settings;
use Illuminate\Broadcasting\Broadcasters\Broadcaster;
use Illuminate\Broadcasting\BroadcastException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DriverShiftSafetyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_a_broadcasting_outage_never_breaks_the_driver_app(): void
    {
        // Pusher unreachable or misconfigured: every broadcast throws.
        Broadcast::extend('failing', fn () => new class extends Broadcaster
        {
            public function auth($request): mixed
            {
                return null;
            }

            public function validAuthenticationResponse($request, $result): mixed
            {
                return null;
            }

            public function broadcast(array $channels, $event, array $payload = []): void
            {
                throw new BroadcastException('Pusher error: cluster not found.');
            }
        });
        config(['broadcasting.default' => 'failing']);

        [, $shift] = $this->driverOnShift();
        $this->postJson(route('api.v1.shift.break.start'))->assertOk();
        $this->postJson(route('api.v1.shift.break.end'))->assertOk();
        $this->postJson(route('api.v1.shift.positions'), ['positions' => [
            ['latitude' => 27.7, 'longitude' => 85.3, 'recorded_at' => now()->toIso8601ZuluString(), 'accuracy' => 5],
        ]])->assertOk();
        $this->postJson(route('api.v1.messages.store'), ['body' => 'Running late'])->assertCreated();
        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'sos'])->assertCreated();
        $this->postJson(route('api.v1.shift.end'))->assertOk();

        $this->assertNotNull($shift->fresh()->ended_at);
    }

    /**
     * @param  list<array<string, mixed>>|null  $checklist
     * @return array{0: User, 1: Shift}
     */
    protected function driverOnShift(?array $checklist = null, ?Truck $truck = null): array
    {
        $driver = User::factory()->driver()->create();
        $truck ? $truck->update(['driver_id' => $driver->id]) : Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);
        $this->postJson(route('api.v1.shift.start'), ['checklist' => $checklist ?? $this->passingChecklist()])->assertCreated();

        return [$driver, $driver->activeShift()->firstOrFail()];
    }

    /**
     * @return list<array<string, mixed>>
     */
    protected function passingChecklist(): array
    {
        return array_map(fn (string $item) => ['item' => $item, 'ok' => true, 'note' => null], Shift::CHECKLIST_ITEMS);
    }

    public function test_the_vehicle_check_is_stored_with_the_shift(): void
    {
        [, $shift] = $this->driverOnShift();

        $this->assertCount(3, $shift->checklist);
        $this->assertSame([], $shift->checklistProblems());
        $this->assertSame(0, Alert::where('rule', 'vehicle_check')->count());
    }

    public function test_a_problem_in_the_vehicle_check_needs_a_note(): void
    {
        $driver = User::factory()->driver()->create();
        Truck::factory()->assignedTo($driver)->create();
        Sanctum::actingAs($driver);

        $this->postJson(route('api.v1.shift.start'), ['checklist' => [['item' => 'hydraulics', 'ok' => false, 'note' => '']]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('checklist.0.note');

        $this->assertNull($driver->activeShift()->first());
    }

    public function test_a_vehicle_check_problem_raises_an_alert_until_a_later_check_passes(): void
    {
        [$driver, $shift] = $this->driverOnShift([
            ['item' => 'tyres', 'ok' => true, 'note' => null],
            ['item' => 'hydraulics', 'ok' => false, 'note' => 'Lift arm leaking oil'],
        ]);

        $alert = Alert::open()->where('rule', 'vehicle_check')->sole();
        $this->assertStringContainsString('Hydraulics (Lift arm leaking oil)', $alert->message);

        // Ending the shift doesn't fix the truck: the alert stays.
        $this->postJson(route('api.v1.shift.end'))->assertOk();
        $this->artisan('smart_bin:check-alerts');
        $this->assertTrue($alert->fresh()->resolved_at === null);

        // The next driver's check of the same truck passes.
        $truck = $shift->truck;
        $truck->update(['driver_id' => null]);
        $this->driverOnShift(truck: $truck);
        $this->artisan('smart_bin:check-alerts');

        $this->assertNotNull($alert->fresh()->resolved_at);
    }

    public function test_ending_a_shift_stores_the_fuel_and_odometer_log(): void
    {
        [, $shift] = $this->driverOnShift();
        $shift->truck->update(['odometer_km' => 48000]);

        $this->postJson(route('api.v1.shift.end'), ['odometer_km' => 48123.4, 'fuel_level' => 'quarter', 'fuel_litres' => 40, 'note' => 'Wipers worn'])
            ->assertOk()
            ->assertJsonPath('data.odometer_km', 48123.4)
            ->assertJsonPath('data.odometer_start_km', 48000)
            ->assertJsonPath('data.fuel_level', 'quarter')
            ->assertJsonPath('data.end_note', 'Wipers worn');

        $this->assertSame(48123.4, $shift->truck->fresh()->odometer_km);
        $this->assertNotNull($shift->fresh()->ended_at);
    }

    public function test_an_odometer_reading_lower_than_the_last_is_rejected(): void
    {
        [, $shift] = $this->driverOnShift();
        $shift->truck->update(['odometer_km' => 50000]);

        $this->postJson(route('api.v1.shift.end'), ['odometer_km' => 49000, 'fuel_level' => 'full'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('odometer_km');

        $this->assertNull($shift->fresh()->ended_at);
    }

    public function test_a_shift_can_still_end_without_a_log(): void
    {
        [, $shift] = $this->driverOnShift();

        $this->postJson(route('api.v1.shift.end'))->assertOk();

        $this->assertNotNull($shift->fresh()->ended_at);
        $this->assertNull($shift->fresh()->odometer_km);
    }

    public function test_a_break_pauses_the_shift_and_shows_on_the_profile(): void
    {
        [, $shift] = $this->driverOnShift();

        $this->postJson(route('api.v1.shift.break.start'))->assertOk()->assertJsonPath('data.break_started_at', fn ($value) => $value !== null);
        // A second tap (or a retry after a lost response) doesn't open another break.
        $this->postJson(route('api.v1.shift.break.start'))->assertOk();
        $this->assertSame(1, $shift->breaks()->count());

        $this->getJson(route('api.v1.me'))->assertJsonPath('data.active_shift.break_started_at', fn ($value) => $value !== null);

        $this->travel(15)->minutes();
        $this->postJson(route('api.v1.shift.break.end'))->assertOk()->assertJsonPath('data.break_started_at', null);
        $this->postJson(route('api.v1.shift.break.end'))->assertOk();

        $this->assertNotNull($shift->breaks()->sole()->ended_at);
        $this->getJson(route('api.v1.me'))->assertJsonPath('data.active_shift.break_started_at', null);
    }

    public function test_ending_a_shift_during_a_break_closes_the_break(): void
    {
        [, $shift] = $this->driverOnShift();
        $this->postJson(route('api.v1.shift.break.start'))->assertOk();

        $this->postJson(route('api.v1.shift.end'))->assertOk();

        $this->assertNotNull($shift->breaks()->sole()->ended_at);
    }

    public function test_breaks_need_a_running_shift(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.shift.break.start'))->assertUnprocessable()->assertJsonValidationErrors('shift');
    }

    public function test_the_shift_summary_shows_breaks_and_the_log_to_its_driver_only(): void
    {
        [$driver, $shift] = $this->driverOnShift();
        $this->postJson(route('api.v1.shift.break.start'))->assertOk();
        $this->travel(10)->minutes();
        $this->postJson(route('api.v1.shift.break.end'))->assertOk();
        $this->postJson(route('api.v1.shift.end'), ['odometer_km' => 100, 'fuel_level' => 'half'])->assertOk();

        $this->getJson(route('api.v1.shifts.show', $shift))
            ->assertOk()
            ->assertJsonPath('data.breaks_count', 1)
            ->assertJsonPath('data.break_seconds', 600)
            ->assertJsonPath('data.reports_count', 0)
            ->assertJsonPath('data.fuel_level', 'half')
            ->assertJsonCount(3, 'data.checklist');

        Sanctum::actingAs(User::factory()->driver()->create());
        $this->getJson(route('api.v1.shifts.show', $shift))->assertNotFound();
    }

    public function test_an_sos_is_stored_with_the_location_and_raises_a_critical_alert_at_once(): void
    {
        [$driver, $shift] = $this->driverOnShift();

        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'sos', 'latitude' => 27.7, 'longitude' => 85.3, 'accuracy' => 12.4])
            ->assertCreated()
            ->assertJsonPath('incident.kind', 'sos');

        $incident = Incident::sole();
        $this->assertSame($shift->id, $incident->shift_id);
        $this->assertSame($shift->truck_id, $incident->truck_id);
        $this->assertSame(12, $incident->accuracy_m);

        $alert = Alert::open()->where('rule', 'incident')->sole();
        $this->assertSame(Alert::SEVERITY_CRITICAL, $alert->severity);
        $this->assertSame("SOS from {$driver->name}", $alert->title);
        $this->assertStringContainsString('27.70000, 85.30000', $alert->message);
    }

    public function test_an_incident_goes_through_without_a_location(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'breakdown', 'note' => 'Engine overheating'])->assertCreated();

        $alert = Alert::open()->where('rule', 'incident')->sole();
        $this->assertSame(Alert::SEVERITY_WARNING, $alert->severity);
        $this->assertStringContainsString('location is unknown', $alert->message);
    }

    public function test_an_incident_needs_a_known_kind(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'party'])->assertUnprocessable()->assertJsonValidationErrors('kind');
    }

    public function test_a_driver_writes_to_dispatch_and_reads_the_conversation_newest_first(): void
    {
        $driver = User::factory()->driver()->create();
        $admin = User::factory()->admin()->create();
        DriverMessage::create(['driver_id' => $driver->id, 'sender_id' => $admin->id, 'from' => DriverMessage::FROM_DISPATCH, 'body' => 'Skip Main Street today']);
        Sanctum::actingAs($driver);

        $this->postJson(route('api.v1.messages.store'), ['body' => '  Road closed at the bridge  '])->assertCreated()->assertJsonPath('data.from', 'driver');

        $this->getJson(route('api.v1.messages.index'))
            ->assertOk()
            ->assertJsonPath('data.0.body', 'Road closed at the bridge')
            ->assertJsonPath('data.1.sender_name', $admin->name)
            ->assertJsonPath('meta.total', 2);

        // Reading the conversation marks dispatch's messages as read.
        $this->assertNotNull(DriverMessage::where('from', DriverMessage::FROM_DISPATCH)->sole()->read_at);
    }

    public function test_drivers_only_see_their_own_conversation(): void
    {
        $other = User::factory()->driver()->create();
        DriverMessage::create(['driver_id' => $other->id, 'sender_id' => $other->id, 'from' => DriverMessage::FROM_DRIVER, 'body' => 'Private']);
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->getJson(route('api.v1.messages.index'))->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_the_profile_carries_the_dispatch_phone(): void
    {
        Settings::set(['dispatch_phone' => '+977 1 4000000']);
        Sanctum::actingAs(User::factory()->driver()->create());

        $this->getJson(route('api.v1.me'))->assertJsonPath('data.dispatch.phone', '+977 1 4000000');
    }

    public function test_dispatch_sees_the_inbox_and_a_reply_reaches_the_driver_by_push(): void
    {
        Http::fake([config('services.expo_push.url') => Http::response(['data' => [['status' => 'ok']]])]);
        $driver = User::factory()->driver()->create();
        PushToken::create(['user_id' => $driver->id, 'token' => 'ExponentPushToken[driver]']);
        DriverMessage::create(['driver_id' => $driver->id, 'sender_id' => $driver->id, 'from' => DriverMessage::FROM_DRIVER, 'body' => 'Truck won’t start']);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)
            ->get(route('dispatch.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Dispatch', shouldExist: false)
                ->where('selectedId', $driver->id)
                ->where('conversations.0.name', $driver->name)
                ->where('conversations.0.unread', 0)
                ->has('messages', 1));
        $this->assertNotNull(DriverMessage::sole()->read_at);

        $this->post(route('dispatch.reply', $driver), ['body' => 'Mechanic on the way'])->assertRedirect(route('dispatch.index', ['driver' => $driver->id]));

        $reply = DriverMessage::where('from', DriverMessage::FROM_DISPATCH)->sole();
        $this->assertSame($admin->id, $reply->sender_id);
        Http::assertSent(fn ($request) => $request[0]['to'] === 'ExponentPushToken[driver]' && $request[0]['data']['type'] === 'message');
    }

    public function test_only_admins_reach_the_dispatch_and_incident_pages(): void
    {
        $this->actingAs(User::factory()->viewer()->create());

        $this->get(route('dispatch.index'))->assertForbidden();
        $this->get(route('incidents.index'))->assertForbidden();
    }

    public function test_resolving_an_incident_resolves_its_alert_and_the_other_way_round(): void
    {
        Sanctum::actingAs(User::factory()->driver()->create());
        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'accident'])->assertCreated();
        $this->postJson(route('api.v1.incidents.store'), ['kind' => 'road_blocked'])->assertCreated();
        [$accident, $blocked] = Incident::orderBy('id')->get();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)
            ->get(route('incidents.index'))
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Incidents', shouldExist: false)->has('incidents.data', 2)->where('counts.open', 2));

        $this->post(route('incidents.resolve', $accident))->assertRedirect();
        $this->assertNotNull($accident->fresh()->resolved_at);
        $this->assertNotNull(Alert::where('dedupe_key', "incident:{$accident->id}")->sole()->resolved_at);

        $this->post(route('alerts.resolve', Alert::where('dedupe_key', "incident:{$blocked->id}")->sole()))->assertRedirect();
        $this->assertNotNull($blocked->fresh()->resolved_at);
    }

    public function test_admins_see_bin_reports_filtered_and_resolving_one_closes_its_alert_at_once(): void
    {
        $overflowing = BinReport::factory()->create(['kind' => 'overflowing']);
        $damaged = BinReport::factory()->create(['kind' => 'damaged']);
        BinReport::factory()->create(['kind' => 'blocked', 'resolved_at' => now()]);
        app(AlertEngine::class)->run();
        $this->actingAs(User::factory()->admin()->create());

        $this->get(route('bin-reports.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('BinReports', shouldExist: false)
                ->has('reports.data', 2)
                ->where('counts.open', 2)
                ->where('counts.byKind.overflowing', 1));

        $this->get(route('bin-reports.index', ['kind' => 'damaged']))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('reports.data', 1)->where('reports.data.0.id', $damaged->id));

        $this->post(route('reports.resolve', $overflowing))->assertRedirect();
        $this->assertNotNull($overflowing->fresh()->resolved_at);
        $this->assertNotNull(Alert::where('dedupe_key', "bin_report:{$overflowing->id}")->sole()->resolved_at);

        // Resolving the alert closes the report too.
        $this->post(route('alerts.resolve', Alert::where('dedupe_key', "bin_report:{$damaged->id}")->sole()))->assertRedirect();
        $this->assertNotNull($damaged->fresh()->resolved_at);
    }

    public function test_the_admin_shift_page_shows_the_vehicle_check_fuel_log_and_breaks(): void
    {
        [, $shift] = $this->driverOnShift([['item' => 'lights', 'ok' => false, 'note' => 'Left indicator out']]);
        $this->postJson(route('api.v1.shift.break.start'))->assertOk();
        $this->postJson(route('api.v1.shift.end'), ['odometer_km' => 1200, 'fuel_level' => 'three_quarters'])->assertOk();

        $this->actingAs(User::factory()->admin()->create())
            ->get(route('shifts.show', $shift))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Shifts/Show', shouldExist: false)
                ->where('vehicle.checklist.0.label', 'Lights')
                ->where('vehicle.checklist.0.note', 'Left indicator out')
                ->where('vehicle.fuelLevel', 'three_quarters')
                ->has('breaks', 1));
    }
}
