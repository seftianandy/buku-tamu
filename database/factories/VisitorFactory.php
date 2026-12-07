<?php

namespace Database\Factories;

use App\Models\Visitor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Visitor>
 */
class VisitorFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'phone' => fake()->numerify('08##########'),
            'origin' => fake()->company(),
            'address' => fake()->address(),
            'email' => fake()->safeEmail(),
            'notes' => null,
            'photo_path' => null,
            'face_descriptors' => [
                array_fill(0, 128, 0.123),
                array_fill(0, 128, 0.234),
                array_fill(0, 128, 0.345),
            ],
            'consent_at' => now(),
        ];
    }
}
