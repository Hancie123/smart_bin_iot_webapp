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
        'bin_readings' => 'Bin readings',
        'alerts' => 'Alerts',
        'collections' => 'Collections',
    ];

    /**
     * Raw readings carry every bin's GPS track, so only admins export them.
     */
    protected const ADMIN_ONLY = ['bin_readings'];

    public function index(Request $request): Response
    {
        $counts = DB::selectOne(<<<'SQL'
            SELECT (SELECT count(*) FROM bin_readings) AS bin_readings,
                   (SELECT count(*) FROM alerts) AS alerts,
                   (SELECT count(*) FROM bin_collections) AS collections,
                   (SELECT min(time) FROM bin_readings) AS first_reading
            SQL);
        $datasets = $this->datasetsFor($request);

        return Inertia::render('Export', [
            'datasets' => collect($datasets)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values(),
            'counts' => array_intersect_key(['bin_readings' => $counts->bin_readings, 'alerts' => $counts->alerts, 'collections' => $counts->collections], $datasets),
            'firstDate' => $counts->first_reading ? CarbonImmutable::parse($counts->first_reading)->setTimezone(Settings::timezone())->toDateString() : null,
            'timezone' => Settings::timezone(),
        ]);
    }

    public function download(Request $request): StreamedResponse
    {
        $data = $request->validate([
            'dataset' => ['required', Rule::in(array_keys($this->datasetsFor($request)))],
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
     * @return array<string, string>
     */
    protected function datasetsFor(Request $request): array
    {
        return $request->user()->isAdmin() ? self::DATASETS : array_diff_key(self::DATASETS, array_flip(self::ADMIN_ONLY));
    }

    /**
     * @return array{0: list<string>, 1: string, 2: list<mixed>}
     */
    protected function query(string $dataset, CarbonImmutable $from, CarbonImmutable $to, string $tz): array
    {
        return match ($dataset) {
            'bin_readings' => [
                ['time_utc', 'time_local', 'bin_code', 'bin_name', 'distance_cm', 'fill_percent', 'latitude', 'longitude', 'temperature_c', 'gas_ppm', 'battery_percent', 'rssi_dbm', 'tilted'],
                "SELECT to_char(r.time AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS time_utc,
                        to_char(r.time AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS time_local,
                        b.code, b.name, r.distance_cm, r.fill_percent, r.latitude, r.longitude, r.temperature, r.gas_ppm, r.battery, r.rssi, r.tilted
                 FROM bin_readings r JOIN bins b ON b.id = r.bin_id
                 WHERE r.time >= ? AND r.time < ? ORDER BY r.time",
                [$tz, $from, $to],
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
            'collections' => [
                ['collected_local', 'bin_code', 'bin_name', 'waste_type', 'zone', 'fill_before_percent', 'source', 'driver'],
                "SELECT to_char(c.collected_at AT TIME ZONE ?, 'YYYY-MM-DD HH24:MI:SS') AS collected_local,
                        b.code, b.name, b.waste_type, z.name AS zone, c.fill_before, c.source, u.name AS driver
                 FROM bin_collections c JOIN bins b ON b.id = c.bin_id
                 LEFT JOIN zones z ON z.id = b.zone_id LEFT JOIN users u ON u.id = c.user_id
                 WHERE c.collected_at >= ? AND c.collected_at < ? ORDER BY c.collected_at",
                [$tz, $from, $to],
            ],
        };
    }
}
