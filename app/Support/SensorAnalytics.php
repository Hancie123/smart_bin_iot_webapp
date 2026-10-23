<?php

namespace App\Support;

use App\Models\Sensor;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SensorAnalytics
{
    /**
     * Supported ranges: hours of history and the bin size for environment readings.
     */
    public const RANGES = [
        '24h' => ['hours' => 24, 'env_bin' => '15 minutes'],
        '7d' => ['hours' => 24 * 7, 'env_bin' => '2 hours'],
        '30d' => ['hours' => 24 * 30, 'env_bin' => '6 hours'],
    ];

    /**
     * How long a sensor may stay silent before it counts as offline. Zigbee motion sensors only
     * report on motion or on their periodic battery check-in; the wired sensors publish every minute.
     */
    protected const OFFLINE_AFTER_MINUTES = [
        Sensor::TYPE_ZIGBEE_MOTION => 120,
        Sensor::TYPE_IR_MOTION => 120,
        Sensor::TYPE_ENVIRONMENT => 5,
    ];

    public readonly string $range;

    public readonly CarbonImmutable $now;

    public readonly CarbonImmutable $since;

    public function __construct(Request $request)
    {
        $this->range = array_key_exists($request->query('range'), self::RANGES) ? $request->query('range') : '24h';
        $this->now = CarbonImmutable::now();
        $this->since = $this->now->subHours(self::RANGES[$this->range]['hours']);
    }

    /**
     * Props every ranged page needs.
     *
     * @return array{range: string, since: string, generatedAt: string}
     */
    public function window(): array
    {
        return [
            'range' => $this->range,
            'since' => $this->since->toIso8601ZuluString(),
            'generatedAt' => $this->now->toIso8601ZuluString(),
        ];
    }

    /**
     * Motion activations (a false/no-state -> true transition per sensor) in 15-minute UTC bins.
     * The client re-buckets them in the viewer's local time, so the bins stay fine-grained here.
     *
     * @return list<array{t: string, location: string, count: int}>
     */
    public function activations(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT date_bin('15 minutes', time, TIMESTAMPTZ '2000-01-01') AS t, location, count(*) AS count
            FROM (
                SELECT m.time,
                       m.occupancy,
                       lag(m.occupancy) OVER (PARTITION BY m.sensor_id ORDER BY m.time) AS previous,
                       coalesce(r.name, s.device_id) AS location
                FROM motion_events m
                JOIN sensors s ON s.id = m.sensor_id
                LEFT JOIN rooms r ON r.id = s.room_id
                WHERE m.time >= ?::timestamptz - interval '1 day'
            ) events
            WHERE occupancy AND previous IS NOT TRUE AND time >= ?
            GROUP BY 1, 2
            ORDER BY 1
            SQL, [$this->since, $this->since]);

        return array_map(fn ($row) => [
            't' => $this->iso($row->t),
            'location' => $row->location,
            'count' => (int) $row->count,
        ], $rows);
    }

    /**
     * @return list<array{t: string, location: string, temperature: float|null, humidity: float|null}>
     */
    public function environment(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT date_bin(?::interval, e.time, TIMESTAMPTZ '2000-01-01') AS t,
                   coalesce(r.name, s.device_id) AS location,
                   avg(e.temperature) AS temperature,
                   avg(e.humidity) AS humidity
            FROM environment_readings e
            JOIN sensors s ON s.id = e.sensor_id
            LEFT JOIN rooms r ON r.id = s.room_id
            WHERE e.time >= ?
            GROUP BY 1, 2
            ORDER BY 1
            SQL, [self::RANGES[$this->range]['env_bin'], $this->since]);

        return array_map(fn ($row) => [
            't' => $this->iso($row->t),
            'location' => $row->location,
            'temperature' => $row->temperature === null ? null : round((float) $row->temperature, 1),
            'humidity' => $row->humidity === null ? null : round((float) $row->humidity, 1),
        ], $rows);
    }

    /**
     * @return array{t: string, location: string}|null
     */
    public function lastMotion(): ?array
    {
        $row = DB::selectOne(<<<'SQL'
            SELECT m.time, coalesce(r.name, s.device_id) AS location
            FROM motion_events m
            JOIN sensors s ON s.id = m.sensor_id
            LEFT JOIN rooms r ON r.id = s.room_id
            WHERE m.occupancy
            ORDER BY m.time DESC
            LIMIT 1
            SQL);

        return $row ? ['t' => $this->iso($row->time), 'location' => $row->location] : null;
    }

    /**
     * The most recent motion per location, all time.
     *
     * @return list<array{location: string, t: string}>
     */
    public function lastMotionByLocation(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT coalesce(r.name, s.device_id) AS location, max(m.time) AS time
            FROM motion_events m
            JOIN sensors s ON s.id = m.sensor_id
            LEFT JOIN rooms r ON r.id = s.room_id
            WHERE m.occupancy
            GROUP BY 1
            ORDER BY 2 DESC
            SQL);

        return array_map(fn ($row) => ['location' => $row->location, 't' => $this->iso($row->time)], $rows);
    }

    /**
     * The most recent reading from each environment sensor.
     *
     * @return list<array{t: string, location: string, temperature: float|null, humidity: float|null}>
     */
    public function latestEnvironment(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT DISTINCT ON (e.sensor_id) e.time, coalesce(r.name, s.device_id) AS location, e.temperature, e.humidity
            FROM environment_readings e
            JOIN sensors s ON s.id = e.sensor_id
            LEFT JOIN rooms r ON r.id = s.room_id
            ORDER BY e.sensor_id, e.time DESC
            SQL);

        return array_map(fn ($row) => [
            't' => $this->iso($row->time),
            'location' => $row->location,
            'temperature' => $row->temperature === null ? null : (float) $row->temperature,
            'humidity' => $row->humidity === null ? null : (float) $row->humidity,
        ], $rows);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function sensors(): array
    {
        return Sensor::with('room')
            ->orderBy('device_id')
            ->get()
            ->map(fn (Sensor $sensor) => [
                'id' => $sensor->id,
                'deviceId' => $sensor->device_id,
                'type' => $sensor->type,
                'room' => $sensor->room?->name,
                'battery' => $sensor->battery,
                'linkQuality' => $sensor->link_quality,
                'lastSeenAt' => $sensor->last_seen_at?->toIso8601ZuluString(),
                'online' => $sensor->last_seen_at !== null
                    && $sensor->last_seen_at->gte($this->now->subMinutes(self::OFFLINE_AFTER_MINUTES[$sensor->type] ?? 120)),
            ])
            ->all();
    }

    protected function iso(string $timestamp): string
    {
        return CarbonImmutable::parse($timestamp)->toIso8601ZuluString();
    }
}
