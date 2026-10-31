<?php

namespace Database\Factories;

use App\Models\Bin;
use App\Models\BinVisit;
use App\Models\Shift;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BinVisit>
 */
class BinVisitFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'shift_id' => Shift::factory(),
            'bin_id' => Bin::factory(),
            'arrived_at' => now(),
            'distance_m' => fake()->numberBetween(1, 25),
        ];
    }
}
