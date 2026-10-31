<?php

namespace Database\Factories;

use App\Models\Truck;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Truck>
 */
class TruckFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Truck '.fake()->unique()->numberBetween(1, 999),
            'plate' => strtoupper(fake()->unique()->bothify('??-####')),
            'active' => true,
        ];
    }

    /**
     * Assigned to the given driver, or a new one.
     */
    public function assignedTo(?User $driver = null): static
    {
        return $this->state(fn () => ['driver_id' => $driver?->id ?? User::factory()->driver()]);
    }
}
