<?php

namespace App\Support;

/**
 * Orders collection stops into a short round from the depot: nearest neighbour for a first
 * route, then 2-opt to untangle crossings. Distances are great-circle, which ranks routes well
 * enough for a few dozen stops; the driving directions themselves come from Google Maps.
 */
class RoutePlanner
{
    protected const EARTH_RADIUS_METRES = 6371000;

    /**
     * Google Maps directions links take at most this many stops between origin and destination.
     */
    public const MAPS_WAYPOINTS = 9;

    /**
     * The most stops planned in one round. Planning grows with the cube of the stop count, so
     * this keeps a request to a fraction of a second; callers plan the fullest bins first.
     */
    public const MAX_STOPS = 100;

    /**
     * Great-circle distance between two points in metres.
     */
    public static function metres(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * self::EARTH_RADIUS_METRES * asin(min(1, sqrt($a)));
    }

    /**
     * The visiting order for the stops. With a start the route leaves from it (and comes back
     * when asked); without one it begins at whichever outlying stop gives the shortest path.
     * Only the first MAX_STOPS stops are planned.
     *
     * @param  array{0: float, 1: float}|null  $start  [latitude, longitude]
     * @param  list<array{0: float, 1: float}>  $stops  [latitude, longitude] each
     * @return array{order: list<int>, legs: list<float>, returnMetres: float, totalMetres: float}
     */
    public function plan(?array $start, array $stops, bool $returnToStart = true): array
    {
        if ($stops === []) {
            return ['order' => [], 'legs' => [], 'returnMetres' => 0.0, 'totalMetres' => 0.0];
        }

        // Node 0 is the start when there is one; stops follow.
        $stops = array_slice($stops, 0, self::MAX_STOPS);
        $nodes = $start ? [$start, ...$stops] : $stops;
        $offset = $start ? 1 : 0;
        $closed = $start !== null && $returnToStart;
        $distance = $this->matrix($nodes);

        $sequence = $start
            ? $this->nearestNeighbour($distance, 0)
            : collect($this->outlying($nodes))
                ->map(fn (int $first) => $this->nearestNeighbour($distance, $first))
                ->sortBy(fn (array $route) => $this->length($route, $distance, false))
                ->first();

        $sequence = $this->twoOpt($sequence, $distance, fixedStart: $start !== null, closed: $closed);

        $legs = [];
        $previous = $start ? 0 : null;
        foreach (array_slice($sequence, $offset) as $node) {
            $legs[] = $previous === null ? 0.0 : $distance[$previous][$node];
            $previous = $node;
        }

        $returnMetres = $closed ? $distance[$previous][0] : 0.0;

        return [
            'order' => array_map(fn (int $node) => $node - $offset, array_slice($sequence, $offset)),
            'legs' => $legs,
            'returnMetres' => $returnMetres,
            'totalMetres' => array_sum($legs) + $returnMetres,
        ];
    }

    /**
     * Google Maps driving-directions links for the route, split into runs that fit the
     * waypoint limit; each run starts where the previous one ended.
     *
     * @param  list<array{0: float, 1: float}>  $points  every point in driving order, depot included
     * @return list<string>
     */
    public static function mapsLinks(array $points): array
    {
        if (count($points) < 2) {
            return [];
        }

        $format = fn (array $point) => sprintf('%.6f,%.6f', $point[0], $point[1]);
        $links = [];
        $chunk = self::MAPS_WAYPOINTS + 1;

        for ($i = 0; $i < count($points) - 1; $i += $chunk) {
            $run = array_slice($points, $i, $chunk + 1);
            $links[] = 'https://www.google.com/maps/dir/?'.http_build_query(array_filter([
                'api' => 1,
                'origin' => $format($run[0]),
                'destination' => $format($run[count($run) - 1]),
                'waypoints' => implode('|', array_map($format, array_slice($run, 1, -1))),
                'travelmode' => 'driving',
            ]));
        }

        return $links;
    }

    /**
     * @param  list<array{0: float, 1: float}>  $nodes
     * @return list<list<float>>
     */
    protected function matrix(array $nodes): array
    {
        $matrix = [];

        foreach ($nodes as $i => $a) {
            foreach ($nodes as $j => $b) {
                $matrix[$i][$j] = $i === $j ? 0.0 : ($matrix[$j][$i] ?? self::metres($a[0], $a[1], $b[0], $b[1]));
            }
        }

        return $matrix;
    }

    /**
     * The furthest stops north, south, east, west and along both diagonals: at most eight places
     * to try starting from, since a short open path begins at its edge, not in the middle.
     *
     * @param  list<array{0: float, 1: float}>  $nodes
     * @return list<int>
     */
    protected function outlying(array $nodes): array
    {
        $candidates = [];

        foreach ([fn (array $p) => $p[0], fn (array $p) => $p[1], fn (array $p) => $p[0] + $p[1], fn (array $p) => $p[0] - $p[1]] as $axis) {
            $values = array_map($axis, $nodes);
            $candidates[] = array_search(min($values), $values, true);
            $candidates[] = array_search(max($values), $values, true);
        }

        return array_values(array_unique($candidates));
    }

    /**
     * @param  list<list<float>>  $distance
     * @return list<int>
     */
    protected function nearestNeighbour(array $distance, int $first): array
    {
        $unvisited = array_flip(array_keys($distance));
        unset($unvisited[$first]);
        $route = [$first];

        while ($unvisited !== []) {
            $current = $route[count($route) - 1];
            $next = array_reduce(array_keys($unvisited), fn (?int $best, int $node) => $best === null || $distance[$current][$node] < $distance[$current][$best] ? $node : $best);
            $route[] = $next;
            unset($unvisited[$next]);
        }

        return $route;
    }

    /**
     * Reverse any stretch of the route that makes it shorter, until no reversal helps.
     *
     * @param  list<int>  $route
     * @param  list<list<float>>  $distance
     * @return list<int>
     */
    protected function twoOpt(array $route, array $distance, bool $fixedStart, bool $closed): array
    {
        $n = count($route);

        for ($improved = true, $passes = 0; $improved && $passes < 50; $passes++) {
            $improved = false;

            for ($i = $fixedStart ? 1 : 0; $i < $n - 1; $i++) {
                for ($k = $i + 1; $k < $n; $k++) {
                    $before = $i > 0 ? $route[$i - 1] : null;
                    $after = $k < $n - 1 ? $route[$k + 1] : ($closed ? $route[0] : null);

                    $delta = ($before === null ? 0 : $distance[$before][$route[$k]] - $distance[$before][$route[$i]])
                        + ($after === null ? 0 : $distance[$route[$i]][$after] - $distance[$route[$k]][$after]);

                    if ($delta < -0.01) {
                        array_splice($route, $i, $k - $i + 1, array_reverse(array_slice($route, $i, $k - $i + 1)));
                        $improved = true;
                    }
                }
            }
        }

        return $route;
    }

    /**
     * @param  list<int>  $route
     * @param  list<list<float>>  $distance
     */
    protected function length(array $route, array $distance, bool $closed): float
    {
        $total = 0.0;

        for ($i = 1; $i < count($route); $i++) {
            $total += $distance[$route[$i - 1]][$route[$i]];
        }

        return $closed ? $total + $distance[$route[count($route) - 1]][$route[0]] : $total;
    }
}
