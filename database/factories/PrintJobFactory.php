<?php

namespace Database\Factories;

use App\Enums\PrintJobStatus;
use App\Models\PrintJob;
use App\Models\Visit;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PrintJob>
 */
class PrintJobFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'visit_id' => Visit::factory(),
            'status' => PrintJobStatus::Pending,
            'attempts' => 0,
        ];
    }
}
