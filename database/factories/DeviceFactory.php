<?php

namespace Database\Factories;

use App\Models\Device;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Device>
 */
class DeviceFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'uid' => fake()->unique()->regexify('[0-9a-f]{16}'),
            'name' => 'smartbin-'.fake()->unique()->numerify('##'),
            'model' => 'Raspberry Pi 5 Model B Rev 1.1',
            'version' => '1.3',
            'sensors' => ['distance', 'temperature'],
            'transport' => 'https',
            'ip' => fake()->localIpv4(),
            'seen_at' => now(),
        ];
    }

    /**
     * A device that registered but has not been in touch since.
     */
    public function neverSeen(): static
    {
        return $this->state(fn () => ['transport' => null, 'ip' => null, 'seen_at' => null]);
    }
}
