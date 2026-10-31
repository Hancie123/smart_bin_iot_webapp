<?php

namespace App\Console\Commands;

use App\Events\SensorActivity;
use App\Models\EnvironmentReading;
use App\Models\MotionEvent;
use App\Models\Sensor;
use App\Support\ListenerStatus;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use PhpMqtt\Client\Contracts\MqttClient;
use PhpMqtt\Client\Facades\MQTT;
use Throwable;

#[Signature('smart_bin:mqtt-listen {--connection= : MQTT connection name from config/mqtt-client.php} {--force : Start even if another listener seems to be running}')]
#[Description('Subscribe to the Smart Bin MQTT topics and store sensor data')]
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
        // zigbee2mqtt/<friendly_name>; other bridge topics are ignored.
        $mqtt->subscribe('zigbee2mqtt/+', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($topic, $message) {
            $this->handleZigbee($topic, $message);
        }));

        // Whether zigbee2mqtt itself is running, and (when its availability feature is on) each device.
        $mqtt->subscribe('zigbee2mqtt/bridge/state', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($message) {
            ListenerStatus::zigbeeBridge($this->availabilityState($message));
        }));
        $mqtt->subscribe('zigbee2mqtt/+/availability', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($topic, $message) {
            ListenerStatus::zigbeeAvailability(substr($topic, strlen('zigbee2mqtt/'), -strlen('/availability')), $this->availabilityState($message));
        }));

        // smart_bin/ir/<area> from smart_bin_wired.py
        $mqtt->subscribe('smart_bin/ir/+', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($topic, $message) {
            $this->handleIr($topic, $message);
        }));

        // smart_bin/env/<room> from smart_bin_wired.py
        $mqtt->subscribe('smart_bin/env/+', fn (string $topic, string $message) => $this->safely($topic, $message, function () use ($topic, $message) {
            $this->handleEnvironment($topic, $message);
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

    protected function handleZigbee(string $topic, string $message): void
    {
        $deviceId = substr($topic, strlen('zigbee2mqtt/'));

        if ($deviceId === 'bridge') {
            return;
        }

        $payload = $this->decode($message);

        if (! array_key_exists('occupancy', $payload)) {
            return;
        }

        $sensor = Sensor::register($deviceId, Sensor::TYPE_ZIGBEE_MOTION);

        $sensor->fill(array_filter([
            'battery' => $payload['battery'] ?? null,
            'link_quality' => $payload['linkquality'] ?? null,
        ], fn ($value) => $value !== null));
        $sensor->last_seen_at = now();
        $sensor->save();

        $this->storeMotion($sensor, (bool) $payload['occupancy']);
    }

    /**
     * zigbee2mqtt sends availability as {"state":"online"} (or plain "online" in older versions).
     */
    protected function availabilityState(string $message): string
    {
        $payload = json_decode($message, true);

        return is_array($payload) ? (string) ($payload['state'] ?? 'unknown') : trim($message);
    }

    protected function handleIr(string $topic, string $message): void
    {
        $area = substr($topic, strlen('smart_bin/ir/'));
        $sensor = Sensor::register("ir_{$area}", Sensor::TYPE_IR_MOTION);

        $sensor->update(['last_seen_at' => now()]);

        $this->storeMotion($sensor, $this->parseMotion($message));
    }

    protected function handleEnvironment(string $topic, string $message): void
    {
        $room = substr($topic, strlen('smart_bin/env/'));
        $sensor = Sensor::register("dht22_{$room}", Sensor::TYPE_ENVIRONMENT);
        $payload = $this->decode($message);

        $temperature = isset($payload['temperature']) ? (float) $payload['temperature'] : null;
        $humidity = isset($payload['humidity']) ? (float) $payload['humidity'] : null;

        if ($temperature === null && $humidity === null) {
            throw new \UnexpectedValueException('Payload has neither temperature nor humidity');
        }

        $sensor->update(['last_seen_at' => now()]);

        EnvironmentReading::create([
            'sensor_id' => $sensor->id,
            'time' => now(),
            'temperature' => $temperature,
            'humidity' => $humidity,
        ]);

        $this->broadcast($sensor, 'environment', ['temperature' => $temperature, 'humidity' => $humidity]);

        $this->line(sprintf(
            '<fg=cyan>env</> %s: %s°C, %s%%',
            $sensor->device_id,
            $temperature ?? '-',
            $humidity ?? '-',
        ));
    }

    protected function storeMotion(Sensor $sensor, bool $occupancy): void
    {
        MotionEvent::create([
            'sensor_id' => $sensor->id,
            'time' => now(),
            'occupancy' => $occupancy,
        ]);

        $this->broadcast($sensor, 'motion', ['occupancy' => $occupancy]);

        $this->line(sprintf(
            '<fg=yellow>motion</> %s: %s',
            $sensor->device_id,
            $occupancy ? 'detected' : 'clear',
        ));
    }

    /**
     * Push the reading to open dashboards. Storage has already succeeded, so a stopped Reverb
     * server only costs the live update, never the data.
     *
     * @param  array<string, mixed>  $payload
     */
    protected function broadcast(Sensor $sensor, string $kind, array $payload): void
    {
        ListenerStatus::messageReceived();

        // A statement closure, so the broadcast (sent when the pending broadcast is destroyed)
        // happens inside rescue().
        rescue(function () use ($sensor, $kind, $payload) {
            broadcast(new SensorActivity($kind, [
                'deviceId' => $sensor->device_id,
                'roomId' => $sensor->room_id,
                'location' => $sensor->room?->name ?? $sensor->device_id,
                ...$payload,
            ]));
        }, report: false);
    }

    /**
     * Accept either a JSON object ({"motion": true}, {"occupancy": 1}, {"state": "detected"})
     * or a plain value ("1", "true", "detected", "on").
     */
    protected function parseMotion(string $message): bool
    {
        $decoded = json_decode($message, true);

        if (is_array($decoded)) {
            foreach (['occupancy', 'motion', 'detected', 'state', 'value'] as $key) {
                if (array_key_exists($key, $decoded)) {
                    return $this->truthy($decoded[$key]);
                }
            }

            throw new \UnexpectedValueException('No motion field in payload');
        }

        return $this->truthy($decoded ?? trim($message));
    }

    protected function truthy(mixed $value): bool
    {
        if (is_string($value)) {
            return in_array(strtolower(trim($value)), ['1', 'true', 'on', 'yes', 'detected', 'motion'], true);
        }

        return (bool) $value;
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
