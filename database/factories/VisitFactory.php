<?php

namespace Database\Factories;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use App\Models\Department;
use App\Models\Visit;
use App\Models\Visitor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Visit>
 */
class VisitFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'visitor_id' => Visitor::factory(),
            'department_id' => Department::factory(),
            'purpose' => fake()->sentence(3),
            'visit_date' => now()->toDateString(),
            'queue_number' => 1,
            'status' => VisitStatus::Waiting,
            'check_in_method' => CheckInMethod::Face,
            'checked_in_at' => now(),
            'serving_started_at' => null,
            'completed_at' => null,
            'served_by' => null,
            'created_by' => null,
        ];
    }
}
