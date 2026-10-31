<?php

namespace Database\Factories;

use App\Models\Shift;
use App\Models\TruckPosition;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TruckPosition>
 */
class TruckPositionFactory extends Factory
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
            'truck_id' => fn (array $attributes) => Shift::find($attributes['shift_id'])->truck_id,
            'time' => now(),
            'latitude' => fake()->latitude(),
            'longitude' => fake()->longitude(),
            'speed_kmh' => fake()->randomFloat(1, 0, 60),
            'heading' => fake()->numberBetween(0, 359),
            'accuracy_m' => fake()->numberBetween(3, 20),
        ];
    }
}
