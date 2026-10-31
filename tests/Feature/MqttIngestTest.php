<?php

namespace Tests\Feature;

use App\Console\Commands\MqttListen;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use App\Support\UnknownDevices;
use Illuminate\Console\OutputStyle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\NullOutput;
use Tests\TestCase;

class MqttIngestTest extends TestCase
{
    use RefreshDatabase;

    protected function listener(): MqttListen
    {
        $command = app(MqttListen::class);
        $command->setOutput(new OutputStyle(new ArrayInput([]), new NullOutput));

        return $command;
    }

    /**
     * Send one fill reading per call, ten seconds apart, as a 100 cm deep bin's device would.
     */
    protected function report(Bin $bin, int ...$fills): void
    {
        foreach ($fills as $fill) {
            $this->travel(10)->seconds();
            $this->listener()->handleBin("smart_bin/bin/{$bin->code}", json_encode(['distance_cm' => 100 - $fill]));
        }
    }

    public function test_an_unknown_device_is_held_for_approval_instead_of_creating_a_bin(): void
    {
        $this->listener()->handleBin('smart_bin/bin/BIN-NEW', json_encode(['distance_cm' => 40]));
        $this->listener()->handleBin('smart_bin/bin/BIN-NEW', json_encode(['distance_cm' => 40]));

        $this->assertSame(0, Bin::count());
        $this->assertSame(0, BinReading::count());
        $this->assertSame(['BIN-NEW'], array_column(UnknownDevices::all(), 'code'));
        $this->assertSame(2, UnknownDevices::all()[0]['messages']);
    }

    public function test_an_invalid_code_in_the_topic_is_ignored(): void
    {
        $this->listener()->handleBin('smart_bin/bin/bad code', json_encode(['distance_cm' => 40]));
        $this->listener()->handleBin('smart_bin/bin/'.str_repeat('a', 65), json_encode(['distance_cm' => 40]));

        $this->assertSame(0, Bin::count());
        $this->assertSame([], UnknownDevices::all());
    }

    public function test_the_list_of_unknown_devices_stays_short(): void
    {
        foreach (range(1, UnknownDevices::LIMIT + 5) as $i) {
            UnknownDevices::seen("BIN-{$i}");
        }

        $this->assertCount(UnknownDevices::LIMIT, UnknownDevices::all());
    }

    public function test_one_spiked_reading_is_neither_an_emptying_nor_a_full_bin(): void
    {
        $bin = Bin::factory()->create(['depth_cm' => 100]);

        $this->report($bin, 60, 60, 95, 60, 60);

        $this->assertSame(0, BinCollection::count());
        $this->assertNull($bin->fresh()->last_emptied_at);
        $this->assertSame(60, $bin->fresh()->fill_percent);
        $this->assertSame(5, BinReading::count(), 'Raw readings are all kept');
    }

    public function test_a_drop_that_lasts_is_logged_as_an_emptying(): void
    {
        $bin = Bin::factory()->create(['depth_cm' => 100]);

        $this->report($bin, 90, 90, 90, 5, 5);

        $this->assertSame(1, BinCollection::count());
        $this->assertSame(90, BinCollection::first()->fill_before);
        $this->assertSame(5, $bin->fresh()->fill_percent);
        $this->assertNotNull($bin->fresh()->last_emptied_at);
    }

    public function test_smoothed_fill_is_the_median_of_the_latest_readings(): void
    {
        $this->assertNull(Bin::smoothedFill([]));
        $this->assertSame(40, Bin::smoothedFill([40]));
        $this->assertSame(60, Bin::smoothedFill([60, 95]), 'An unconfirmed jump is not believed yet');
        $this->assertSame(60, Bin::smoothedFill([60, 95, 60]));
    }
}
