<?php

namespace App\Http\Controllers;

use App\Support\Audit;
use App\Support\Settings;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportController extends Controller
{
    /**
     * Datasets: label, CSV header, and the query producing rows for a time window.
     */
    protected const DATASETS = [
        'motion' => 'Motion events',
        'environment' => 'Environment readings',
        'hourly' => 'Hourly activity summary',
        'alerts' => 'Alerts',
    ];

    public function index(): Response
    {
        $counts = DB::selectOne(<<<'SQL'
            SELECT (SELECT count(*) FROM motion_events) AS motion,
                   (SELECT count(*) FROM environment_readings) AS environment,
                   (SELECT count(*) FROM alerts) AS alerts,
                   (SELECT min(time) FROM motion_events) AS first_motion,
                   (SELECT min(time) FROM environment_readings) AS first_environment
            SQL);

        $first = collect([$counts->first_motion, $counts->first_environment])->filter()->min();

        return Inertia::render('Export', [
            'datasets' => collect(self::DATASETS)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values(),
            'counts' => ['motion' => $counts->motion, 'environment' => $counts->environment, 'alerts' => $counts->alerts],
            'firstDate' => $first ? CarbonImmutable::parse($first)->setTimezone(Settings::timezone())->toDateString() : null,
            'timezone' => Settings::timezone(),
        ]);
    }

    public function download(Request $request): StreamedResponse
    {
        $data = $request->validate([
            'dataset' => ['required', Rule::in(array_keys(self::DATASETS))],
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        $tz = Settings::timezone();
        $from = CarbonImmutable::parse($data['from'], $tz)->startOfDay()->utc();
        $to = CarbonImmutable::parse($data['to'], $tz)->addDay()->startOfDay()->utc();

        Audit::log('data.exported', 'Exported '.self::DATASETS[$data['dataset']]." ({$data['from']} to {$data['to']})", $data);

        $filename = "smart-bin-{$data['dataset']}-{$data['from']}-to-{$data['to']}.csv";

        return response()->streamDownload(function () use ($data, $from, $to, $tz) {
            $out = fopen('php://output', 'w');
            [$header, $sql, $bindings] = $this->query($data['dataset'], $from, $to, $tz);

            fputcsv($out, $header);
            foreach (DB::cursor($sql, $bindings) as $row) {
                fputcsv($out, array_values((array) $row));
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * @return array{0: list<string>, 1: string, 2: list<mixed>}
     */
    protected function query(string $dataset, CarbonImmutable $from, CarbonImmutable $to, string $tz): array
    {
        $location = 'coalesce(r.name, s.device_id)';

        return match ($dataset) {
            'motion' => [
                ['time_utc', 'time_local', 'device_id', 'room', 'room_kind', 'occupancy'],
                "SELECT to_char(m.time AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS time_utc,
                        to_char(m.time AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS time_local,
                        s.device_id, r.name AS room, r.kind AS room_kind, m.occupancy::int AS occupancy
                 FROM motion_events m JOIN sensors s ON s.id = m.sensor_id LEFT JOIN rooms r ON r.id = s.room_id
                 WHERE m.time >= ? AND m.time < ? ORDER BY m.time",
                [$tz, $from, $to],
            ],
            'environment' => [
                ['time_utc', 'time_local', 'device_id', 'room', 'temperature_c', 'humidity_percent'],
                "SELECT to_char(e.time AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS time_utc,
                        to_char(e.time AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS time_local,
                        s.device_id, r.name AS room, e.temperature, e.humidity
                 FROM environment_readings e JOIN sensors s ON s.id = e.sensor_id LEFT JOIN rooms r ON r.id = s.room_id
                 WHERE e.time >= ? AND e.time < ? ORDER BY e.time",
                [$tz, $from, $to],
            ],
            'hourly' => [
                ['hour_local', 'location', 'activations'],
                "SELECT to_char(date_trunc('hour', time AT TIME ZONE ?), 'YYYY-MM-DD HH24:00') AS hour_local, location, count(*) AS activations
                 FROM (
                     SELECT m.time, m.occupancy, {$location} AS location,
                            lag(m.occupancy) OVER (PARTITION BY m.sensor_id ORDER BY m.time) AS previous
                     FROM motion_events m JOIN sensors s ON s.id = m.sensor_id LEFT JOIN rooms r ON r.id = s.room_id
                     WHERE m.time >= ?::timestamptz - interval '1 day' AND m.time < ?
                 ) events
                 WHERE occupancy AND previous IS NOT TRUE AND time >= ?
                 GROUP BY 1, 2 ORDER BY 1, 2",
                [$tz, $from, $to, $from],
            ],
            'alerts' => [
                ['triggered_local', 'severity', 'rule', 'title', 'message', 'acknowledged_local', 'acknowledged_by', 'resolved_local', 'resolved_by'],
                "SELECT to_char(a.triggered_at AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS triggered_local, a.severity, a.rule, a.title, a.message,
                        to_char(a.acknowledged_at AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS acknowledged_local, ack.name AS acknowledged_by,
                        to_char(a.resolved_at AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS resolved_local,
                        CASE WHEN a.resolved_at IS NOT NULL THEN coalesce(res.name, 'automatic') END AS resolved_by
                 FROM alerts a LEFT JOIN users ack ON ack.id = a.acknowledged_by LEFT JOIN users res ON res.id = a.resolved_by
                 WHERE a.triggered_at >= ? AND a.triggered_at < ? ORDER BY a.triggered_at",
                [$tz, $tz, $tz, $from, $to],
            ],
        };
    }
}
