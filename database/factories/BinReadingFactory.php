<?php

namespace Database\Factories;

use App\Models\Bin;
use App\Models\BinReading;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BinReading>
 */
class BinReadingFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $fill = fake()->numberBetween(0, 100);

        return [
            'bin_id' => Bin::factory(),
            'time' => now(),
            'distance_cm' => 100 - $fill,
            'fill_percent' => $fill,
            'temperature' => fake()->randomFloat(1, 15, 35),
            'gas_ppm' => fake()->randomFloat(1, 300, 1200),
        ];
    }
}
