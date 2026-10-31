<?php

namespace Tests\Unit;

use App\Support\RoutePlanner;
use PHPUnit\Framework\TestCase;

class RoutePlannerTest extends TestCase
{
    public function test_stops_along_a_road_are_visited_in_order_from_the_depot(): void
    {
        // Four bins due east of the depot, given out of order.
        $stops = [[0, 0.03], [0, 0.01], [0, 0.04], [0, 0.02]];

        $plan = (new RoutePlanner)->plan([0, 0], $stops);

        $this->assertSame([1, 3, 0, 2], $plan['order']);
        $this->assertEqualsWithDelta(1112, $plan['legs'][0], 5, 'First leg is about 1.1 km');
        $this->assertEqualsWithDelta(4448, $plan['returnMetres'], 10, 'Back from the furthest bin');
        $this->assertEqualsWithDelta(8896, $plan['totalMetres'], 20);
    }

    public function test_two_opt_untangles_a_crossing_route(): void
    {
        // Corners of a square: a round through them should not cross itself.
        $stops = [[0.01, 0.01], [0, 0.01], [0.01, 0]];

        $plan = (new RoutePlanner)->plan([0, 0], $stops);

        $this->assertContains($plan['order'], [[1, 0, 2], [2, 0, 1]]);
    }

    public function test_without_a_depot_the_path_starts_at_an_end(): void
    {
        $stops = [[0, 0.02], [0, 0.04], [0, 0.01], [0, 0.03]];

        $plan = (new RoutePlanner)->plan(null, $stops, returnToStart: true);

        $this->assertContains($plan['order'], [[2, 0, 3, 1], [1, 3, 0, 2]]);
        $this->assertSame(0.0, $plan['returnMetres']);
    }

    public function test_a_large_round_without_a_depot_is_capped_and_still_starts_at_an_end(): void
    {
        $stops = array_map(fn (int $i) => [0, $i / 1000], range(RoutePlanner::MAX_STOPS + 49, 0));

        $plan = (new RoutePlanner)->plan(null, $stops);

        $this->assertCount(RoutePlanner::MAX_STOPS, $plan['order']);
        $this->assertContains($plan['order'][0], [0, RoutePlanner::MAX_STOPS - 1], 'Starts at one end of the line');
    }

    public function test_google_maps_links_are_split_to_fit_the_waypoint_limit(): void
    {
        $points = array_map(fn (int $i) => [0, $i / 100], range(0, 11));

        $links = RoutePlanner::mapsLinks($points);

        $this->assertCount(2, $links);
        parse_str(parse_url($links[0], PHP_URL_QUERY), $first);
        parse_str(parse_url($links[1], PHP_URL_QUERY), $second);
        $this->assertCount(9, explode('|', $first['waypoints']));
        $this->assertSame($first['destination'], $second['origin'], 'The second run carries on from where the first ended');
        $this->assertSame('0.000000,0.110000', $second['destination']);
        $this->assertSame('driving', $first['travelmode']);
    }

    public function test_distance_between_two_points(): void
    {
        // One degree of latitude is about 111.19 km anywhere on Earth.
        $this->assertEqualsWithDelta(111195, RoutePlanner::metres(27, 85, 28, 85), 10);
        $this->assertSame(0.0, RoutePlanner::metres(27.7, 85.3, 27.7, 85.3));
    }
}
