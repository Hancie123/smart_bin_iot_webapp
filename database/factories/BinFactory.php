<?php

namespace Database\Factories;

use App\Models\Bin;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Bin>
 */
class BinFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'code' => 'BIN-'.fake()->unique()->numerify('###'),
            'name' => fake()->streetName().' bin',
            'address' => fake()->streetAddress(),
            'waste_type' => Bin::WASTE_GENERAL,
            'depth_cm' => 100,
            'latitude' => fake()->latitude(),
            'longitude' => fake()->longitude(),
        ];
    }

    /**
     * A bin whose device has reported recently with the given fill level.
     */
    public function reporting(int $fillPercent = 40, float $gasPpm = 300, float $temperature = 22): static
    {
        return $this->state(fn (array $attributes) => [
            'distance_cm' => $attributes['depth_cm'] * (100 - $fillPercent) / 100,
            'fill_percent' => $fillPercent,
            'gas_ppm' => $gasPpm,
            'temperature' => $temperature,
            'last_seen_at' => now(),
        ]);
    }
}
