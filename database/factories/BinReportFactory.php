<?php

namespace Database\Factories;

use App\Models\Bin;
use App\Models\BinReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BinReport>
 */
class BinReportFactory extends Factory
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
            'user_id' => User::factory()->driver(),
            'kind' => fake()->randomElement(BinReport::KINDS),
            'note' => fake()->sentence(),
        ];
    }
}
