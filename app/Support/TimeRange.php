<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;

/**
 * The time window a history page shows, from its `range` query parameter.
 */
class TimeRange
{
    /**
     * Supported ranges: hours of history and the interval, in seconds, readings are averaged into.
     */
    public const RANGES = [
        // Raw detail: devices can report every few seconds.
        '1h' => ['hours' => 1, 'bin' => 5],
        '24h' => ['hours' => 24, 'bin' => 5 * 60],
        '7d' => ['hours' => 24 * 7, 'bin' => 30 * 60],
        '30d' => ['hours' => 24 * 30, 'bin' => 2 * 3600],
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

    public function intervalSeconds(): int
    {
        return self::RANGES[$this->range]['bin'];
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
}
