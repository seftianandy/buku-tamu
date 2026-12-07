<?php

namespace Tests\Feature;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use App\Models\Department;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\VisitService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpireStaleVisitsTest extends TestCase
{
    use RefreshDatabase;

    public function test_command_expires_active_visits_from_previous_days_only(): void
    {
        $stale = Visit::factory()->create(['visit_date' => now()->subDay()->toDateString()]);
        $staleServing = Visit::factory()->create([
            'visit_date' => now()->subDays(2)->toDateString(),
            'status' => VisitStatus::Serving,
        ]);
        $completed = Visit::factory()->create([
            'visit_date' => now()->subDay()->toDateString(),
            'status' => VisitStatus::Completed,
        ]);
        $today = Visit::factory()->create();

        $this->artisan('visits:expire-stale')->assertSuccessful();

        $this->assertSame(VisitStatus::Expired, $stale->fresh()->status);
        $this->assertSame(VisitStatus::Expired, $staleServing->fresh()->status);
        $this->assertSame(VisitStatus::Completed, $completed->fresh()->status);
        $this->assertSame(VisitStatus::Waiting, $today->fresh()->status);
    }

    public function test_stale_visit_from_yesterday_does_not_block_a_new_check_in(): void
    {
        $visitor = Visitor::factory()->create();
        $department = Department::factory()->create();
        Visit::factory()->create([
            'visitor_id' => $visitor->id,
            'department_id' => $department->id,
            'visit_date' => now()->subDay()->toDateString(),
        ]);

        $visit = app(VisitService::class)->checkIn($visitor, $department, 'Lagi', CheckInMethod::Face);

        $this->assertSame(1, $visit->queue_number);
    }
}
