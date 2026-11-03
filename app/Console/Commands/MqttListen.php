<?php

namespace App\Console\Commands;

use App\Models\Bin;
use App\Models\Device;
use App\Support\BinIngest;
use App\Support\ListenerStatus;
use App\Support\UnknownDevices;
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
     * One smart bin message, stored by BinIngest. Messages for codes no bin has are set aside
     * for an admin to approve.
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

        $payload = $this->decode($message);
        $details = Device::details($payload['device'] ?? null);

        // MQTT devices are known by their topic, so the bin's device record is made on first sight.
        if ($details !== null || $bin->device !== null) {
            ($bin->device ?? $bin->device()->create())->recordContact($payload['device'] ?? null, 'mqtt');
        }

        $reading = BinIngest::record($bin, $payload);

        if ($reading === []) {
            if ($details === null) {
                throw new \UnexpectedValueException('Payload has no distance, location, temperature, gas or device status');
            }

            $this->line("<fg=green>bin</> {$bin->code}: device check-in");

            return;
        }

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
