<?php

namespace App\Support;

use App\Models\Room;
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
        // About 700-1,440 points per line, so the 3-second refresh visibly moves the graph.
        '24h' => ['hours' => 24, 'env_bin' => '1 minute'],
        '7d' => ['hours' => 24 * 7, 'env_bin' => '15 minutes'],
        '30d' => ['hours' => 24 * 30, 'env_bin' => '1 hour'],
    ];

    public readonly string $range;

    public readonly CarbonImmutable $now;

    public readonly CarbonImmutable $since;

    /**
     * A motion sensor heard from this recently is certainly online. Past it, but inside the
     * offline window, it is only "idle": a quiet room and a dead sensor look the same.
     */
    public const RECENT_MOTION_MINUTES = 15;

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
        $listenerOnline = ListenerStatus::status()['online'];
        $bridge = ListenerStatus::zigbeeBridgeState();

        return Sensor::with('room')
            ->orderBy('device_id')
            ->get()
            ->map(fn (Sensor $sensor) => [
                'id' => $sensor->id,
                'deviceId' => $sensor->device_id,
                'type' => $sensor->type,
                'roomId' => $sensor->room_id,
                'room' => $sensor->room?->name,
                'battery' => $sensor->battery,
                'linkQuality' => $sensor->link_quality,
                'lastSeenAt' => $sensor->last_seen_at?->toIso8601ZuluString(),
                ...self::status($sensor, $this->now, $listenerOnline, $bridge),
            ])
            ->all();
    }

    /**
     * Display status: online, idle (motion sensor quiet but inside its offline window), offline,
     * or unknown while the collector is stopped and nothing new can arrive.
     *
     * @return array{status: string, online: bool}
     */
    public static function status(Sensor $sensor, CarbonImmutable $now, bool $listenerOnline, ?string $bridge): array
    {
        $zigbee = $sensor->type === Sensor::TYPE_ZIGBEE_MOTION;

        $status = match (true) {
            ! $listenerOnline => 'unknown',
            $zigbee && ($bridge === 'offline' || ListenerStatus::zigbeeAvailabilityState($sensor->device_id) === 'offline') => 'offline',
            ! self::isOnline($sensor, $now) => 'offline',
            $sensor->type !== Sensor::TYPE_ENVIRONMENT && $sensor->last_seen_at->lt($now->subMinutes(self::RECENT_MOTION_MINUTES)) => 'idle',
            default => 'online',
        };

        return ['status' => $status, 'online' => $status === 'online'];
    }

    /**
     * Whether a sensor has reported recently enough. Zigbee motion sensors only report on motion
     * or their periodic battery check-in; the wired sensors publish every minute.
     */
    public static function isOnline(Sensor $sensor, ?CarbonImmutable $now = null): bool
    {
        $minutes = $sensor->type === Sensor::TYPE_ENVIRONMENT
            ? Settings::get('offline_environment_minutes')
            : Settings::get('offline_motion_minutes');

        return $sensor->last_seen_at !== null
            && $sensor->last_seen_at->gte(($now ?? CarbonImmutable::now())->subMinutes((int) $minutes));
    }

    /**
     * Activations in the equally long period just before this window, for "vs previous" deltas.
     */
    public function previousActivationTotal(): int
    {
        $length = self::RANGES[$this->range]['hours'];

        return app(ActivityInsights::class)->activationCount($this->since->subHours($length), $this->since);
    }

    /**
     * Per-room live state for the floor plan: last motion, whether it is occupied now, and the
     * latest environment reading.
     *
     * @return list<array<string, mixed>>
     */
    public function roomStates(): array
    {
        $motion = collect(DB::select(<<<'SQL'
            SELECT s.room_id, max(m.time) FILTER (WHERE m.occupancy) AS last_motion
            FROM motion_events m
            JOIN sensors s ON s.id = m.sensor_id
            WHERE s.room_id IS NOT NULL
            GROUP BY s.room_id
            SQL))->keyBy('room_id');

        // A room is occupied while any of its motion sensors' latest state is occupancy = true.
        $occupied = collect(DB::select(<<<'SQL'
            SELECT DISTINCT s.room_id
            FROM sensors s
            JOIN LATERAL (
                SELECT occupancy, time FROM motion_events WHERE sensor_id = s.id ORDER BY time DESC LIMIT 1
            ) latest ON true
            WHERE s.room_id IS NOT NULL AND latest.occupancy AND latest.time >= now() - interval '10 minutes'
            SQL))->pluck('room_id')->flip();

        $environment = collect(DB::select(<<<'SQL'
            SELECT DISTINCT ON (s.room_id) s.room_id, e.time, e.temperature, e.humidity
            FROM environment_readings e
            JOIN sensors s ON s.id = e.sensor_id
            WHERE s.room_id IS NOT NULL
            ORDER BY s.room_id, e.time DESC
            SQL))->keyBy('room_id');

        return Room::withCount('sensors')->orderBy('name')->get()->map(fn (Room $room) => [
            'id' => $room->id,
            'name' => $room->name,
            'kind' => $room->kind,
            'plan' => $room->plan_x === null ? null : [
                'x' => $room->plan_x, 'y' => $room->plan_y, 'w' => $room->plan_w, 'h' => $room->plan_h,
            ],
            'sensorCount' => $room->sensors_count,
            'lastMotion' => ($t = $motion[$room->id]->last_motion ?? null) ? $this->iso($t) : null,
            'occupied' => $occupied->has($room->id),
            'temperature' => isset($environment[$room->id]->temperature) ? (float) $environment[$room->id]->temperature : null,
            'humidity' => isset($environment[$room->id]->humidity) ? (float) $environment[$room->id]->humidity : null,
        ])->all();
    }

    protected function iso(string $timestamp): string
    {
        return CarbonImmutable::parse($timestamp)->toIso8601ZuluString();
    }
}
