<?php

namespace Database\Factories;

use App\Enums\AdvertisementType;
use App\Models\Advertisement;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Advertisement>
 */
class AdvertisementFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'title' => fake()->words(3, true),
            'type' => AdvertisementType::Image,
            'path' => 'advertisements/'.fake()->uuid().'.jpg',
            'duration_seconds' => 10,
            'sort_order' => 0,
            'is_active' => true,
        ];
    }
}
