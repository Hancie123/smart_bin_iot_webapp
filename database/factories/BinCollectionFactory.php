<?php

namespace Database\Factories;

use App\Models\Bin;
use App\Models\BinCollection;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BinCollection>
 */
class BinCollectionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'bin_id' => Bin::factory(),
            'user_id' => null,
            'collected_at' => now(),
            'fill_before' => fake()->numberBetween(60, 100),
            'source' => BinCollection::SOURCE_SENSOR,
        ];
    }
}
