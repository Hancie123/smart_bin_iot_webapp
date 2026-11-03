<?php

namespace App\Support;

use App\Events\BinActivity;
use App\Models\Bin;
use App\Models\BinCollection;
use App\Models\BinReading;
use Carbon\CarbonImmutable;

/**
 * Stores one smart bin message, however it arrived: over MQTT from `smart_bin:mqtt-listen` or
 * over HTTPS from POST /api/v1/device/readings.
 */
class BinIngest
{
    /**
     * One smart bin message: {"distance_cm", "lat", "lng", "temperature", "gas", "battery",
     * "rssi", "tilt"}, any of them optional. A 0,0 position is a GPS without a fix and is
     * ignored. The raw reading is stored, while the bin's fill is smoothed over the latest
     * readings; a big drop in that is logged as the bin being emptied. The first GPS fix
     * becomes the bin's home.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, float|int|bool> the stored reading
     *
     * @throws \UnexpectedValueException when the payload holds nothing to store
     */
    public static function record(Bin $bin, array $payload): array
    {
        $reading = self::reading($payload, $bin->depth_cm);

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

        self::broadcast($bin->code, $reading);

        return $reading;
    }

    /**
     * The stored values from a bin payload, accepting a few common key spellings. Fill comes
     * from the ultrasonic distance and the bin's depth. Battery is a percentage, rssi is in dBm,
     * and the tilt or tamper flag accepts true/false, 1/0 or "true"/"false".
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, float|int|bool>
     */
    public static function reading(array $payload, int $depthCm): array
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
     * Push the reading to open dashboards. Storage has already succeeded, so a stopped broadcast
     * server only costs the live update, never the data.
     *
     * @param  array<string, mixed>  $reading
     */
    protected static function broadcast(string $deviceId, array $reading): void
    {
        ListenerStatus::messageReceived();

        // A statement closure, so the broadcast (sent when the pending broadcast is destroyed)
        // happens inside rescue().
        rescue(function () use ($deviceId, $reading) {
            broadcast(new BinActivity('bin', [
                'deviceId' => $deviceId,
                'location' => $deviceId,
                ...$reading,
            ]));
        }, report: false);
    }
}
