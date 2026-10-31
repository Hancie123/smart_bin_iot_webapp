<?php

namespace App\Console\Commands;

use App\Events\SensorActivity;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use App\Support\ListenerStatus;
use App\Support\UnknownDevices;
use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use PhpMqtt\Client\Contracts\MqttClient;
use PhpMqtt\Client\Facades\MQTT;
use Throwable;

#[Signature('smart_bin:mqtt-listen {--connection= : MQTT connection name from config/mqtt-client.php} {--force : Start even if another listener seems to be running}')]
#[Description('Subscribe to the Smart Bin MQTT topics and store smart bin readings')]
class MqttListen extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        // Two listeners share one MQTT client ID, so the broker would keep disconnecting them in
        // turn. A heartbeat in the last minute means another one is alive.
        $heartbeat = ListenerStatus::status()['heartbeatAt'];
        $age = $heartbeat ? (int) now()->diffInSeconds($heartbeat, absolute: true) : null;
        if (! $this->option('force') && $age !== null && $age < 60) {
            $this->error("Another Smart Bin listener checked in {$age}s ago. Stop it first, or use --force.");

            return self::FAILURE;
        }

        $mqtt = MQTT::connection($this->option('connection'));

        $this->info('Connected to MQTT broker '.config('mqtt-client.connections.default.host').', listening...');

        $this->subscribe($mqtt);

        // Heartbeat so the dashboard and alert rules can tell when collection has stopped.
        ListenerStatus::heartbeat();
        $lastHeartbeat = microtime(true);
        $mqtt->registerLoopEventHandler(function () use (&$lastHeartbeat) {
            if (microtime(true) - $lastHeartbeat >= 30) {
                $this->safely('heartbeat', '', fn () => ListenerStatus::heartbeat());
                $lastHeartbeat = microtime(true);
            }
        });

        // The persistent session should keep subscriptions across reconnects, but resubscribing is
        // idempotent and covers a broker restart that lost the session.
        $mqtt->registerConnectedEventHandler(function (MqttClient $client, bool $isAutoReconnect) {
            if ($isAutoReconnect) {
                $this->warn('Reconnected to MQTT broker, resubscribing...');
                $this->subscribe($client);
            }
        });

        $mqtt->loop(true);
        $mqtt->disconnect();

        return self::SUCCESS;
    }

    protected function subscribe(MqttClient $mqtt): void
    {
        // smart_bin/bin/<code> from each smart bin: fill distance, GPS, temperature and gas in one JSON.
        $mqtt->subscribe('smart_bin/bin/+', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($topic, $message) {
            $this->handleBin($topic, $message);
        }));
    }

    /**
     * Run a message handler, logging any failure so one bad payload never stops the listener.
     */
    protected function safely(string $topic, string $message, callable $handler): void
    {
        try {
            $handler();
        } catch (Throwable $e) {
            $this->error("Failed to handle {$topic}: {$e->getMessage()}");
            Log::warning('Smart Bin MQTT message failed', [
                'topic' => $topic,
                'message' => $message,
                'exception' => $e,
            ]);
        }
    }

    /**
     * One smart bin message: {"distance_cm", "lat", "lng", "temperature", "gas", "battery",
     * "rssi", "tilt"}, any of them optional. A 0,0 position is a GPS without a fix and is
     * ignored. Messages for codes no bin has are set aside for an admin to approve. The raw
     * reading is stored, while the bin's fill is smoothed over the latest readings; a big drop
     * in that is logged as the bin being emptied. The first GPS fix becomes the bin's home.
     */
    public function handleBin(string $topic, string $message): void
    {
        $code = substr($topic, strlen('smart_bin/bin/'));

        // Quietly, so junk topics cannot flood the log either.
        if (! Bin::isValidCode($code)) {
            $this->warn('Ignored a message on a topic with an invalid bin code.');

            return;
        }

        $bin = Bin::forDevice($code);

        if ($bin === null) {
            UnknownDevices::seen($code);
            $this->warn("Ignored a message from unknown device {$code}; add it on the Bins page to save its readings.");

            return;
        }

        $reading = self::binReading($this->decode($message), $bin->depth_cm);

        if ($reading === []) {
            throw new \UnexpectedValueException('Payload has no distance, location, temperature, gas or device status');
        }

        $now = CarbonImmutable::now();
        $previousFill = $bin->fill_percent;
        $recentFills = isset($reading['fill_percent'])
            ? $bin->readings()->whereNotNull('fill_percent')->latest('time')->latest('id')->limit(Bin::FILL_SMOOTHING_READINGS - 1)->pluck('fill_percent')->reverse()->all()
            : [];

        BinReading::create(['bin_id' => $bin->id, 'time' => $now, ...$reading]);
        $bin->fill($reading);
        $bin->last_seen_at = $now;

        if (isset($reading['fill_percent'])) {
            $bin->fill_percent = Bin::smoothedFill([...array_map('intval', $recentFills), $reading['fill_percent']]);

            if ($previousFill !== null && $previousFill - $bin->fill_percent >= BinCollection::EMPTIED_DROP_PERCENT) {
                BinCollection::recordFromSensor($bin, $previousFill, $now);
            }
        }

        if ($bin->home_latitude === null && isset($reading['latitude'])) {
            $bin->home_latitude = $reading['latitude'];
            $bin->home_longitude = $reading['longitude'];
        }

        $bin->save();

        $this->broadcast($bin->code, 'bin', $reading);

        $this->line(sprintf(
            '<fg=green>bin</> %s: %s%% full, %s°C, %s ppm%s',
            $bin->code,
            $reading['fill_percent'] ?? '-',
            $reading['temperature'] ?? '-',
            $reading['gas_ppm'] ?? '-',
            isset($reading['latitude']) ? sprintf(', at %.5f,%.5f', $reading['latitude'], $reading['longitude']) : '',
        ));
    }

    /**
     * The stored values from a bin payload, accepting a few common key spellings. Fill comes
     * from the ultrasonic distance and the bin's depth. Battery is a percentage, rssi is in dBm,
     * and the tilt or tamper flag accepts true/false, 1/0 or "true"/"false".
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, float|int|bool>
     */
    public static function binReading(array $payload, int $depthCm): array
    {
        $number = function (string ...$keys) use ($payload): ?float {
            foreach ($keys as $key) {
                if (isset($payload[$key]) && is_numeric($payload[$key])) {
                    return (float) $payload[$key];
                }
            }

            return null;
        };

        $distance = $number('distance_cm', 'distance');
        $latitude = $number('lat', 'latitude');
        $longitude = $number('lng', 'lon', 'longitude');
        $battery = $number('battery', 'batt', 'battery_percent');
        $rssi = $number('rssi', 'signal');
        $tilted = null;
        foreach (['tilt', 'tilted', 'tamper', 'tampered'] as $key) {
            if (array_key_exists($key, $payload)) {
                $tilted = filter_var($payload[$key], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
                break;
            }
        }

        $hasFix = $latitude !== null && $longitude !== null
            && abs($latitude) <= 90 && abs($longitude) <= 180
            && ! ($latitude === 0.0 && $longitude === 0.0);

        return array_filter([
            'distance_cm' => $distance,
            'fill_percent' => $distance === null ? null : Bin::fillFromDistance($distance, $depthCm),
            'latitude' => $hasFix ? $latitude : null,
            'longitude' => $hasFix ? $longitude : null,
            'temperature' => $number('temperature', 'temp'),
            'gas_ppm' => $number('gas', 'gas_ppm'),
            'battery' => $battery === null ? null : (int) round(max(0, min(100, $battery))),
            'rssi' => $rssi === null ? null : (int) round(max(-150, min(0, $rssi))),
            'tilted' => $tilted,
        ], fn ($value) => $value !== null);
    }

    /**
     * Push the reading to open dashboards. Storage has already succeeded, so a stopped Reverb
     * server only costs the live update, never the data.
     *
     * @param  array<string, mixed>  $payload
     */
    protected function broadcast(string $deviceId, string $kind, array $payload): void
    {
        ListenerStatus::messageReceived();

        // A statement closure, so the broadcast (sent when the pending broadcast is destroyed)
        // happens inside rescue().
        rescue(function () use ($deviceId, $kind, $payload) {
            broadcast(new SensorActivity($kind, [
                'deviceId' => $deviceId,
                'location' => $deviceId,
                ...$payload,
            ]));
        }, report: false);
    }

    /**
     * @return array<string, mixed>
     */
    protected function decode(string $message): array
    {
        $payload = json_decode($message, true, flags: JSON_THROW_ON_ERROR);

        if (! is_array($payload)) {
            throw new \UnexpectedValueException('Payload is not a JSON object');
        }

        return $payload;
    }
}
