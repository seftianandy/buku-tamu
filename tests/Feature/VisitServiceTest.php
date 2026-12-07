<?php

namespace Tests\Feature;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use App\Events\VisitCheckedIn;
use App\Events\VisitStatusChanged;
use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\VisitService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class VisitServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_check_in_creates_daily_queue_numbers(): void
    {
        $department = Department::factory()->create(['code' => 'HMR']);
        $firstVisitor = Visitor::factory()->create();
        $secondVisitor = Visitor::factory()->create();

        $service = app(VisitService::class);

        $first = $service->checkIn($firstVisitor, $department, 'Koordinasi', CheckInMethod::Face);
        $second = $service->checkIn($secondVisitor, $department, 'Audiensi', CheckInMethod::Face);

        $this->assertSame('HMR-001', $first->queue_label);
        $this->assertSame('HMR-002', $second->queue_label);
        $this->assertSame(VisitStatus::Waiting, $first->status);
        $this->assertSame(CheckInMethod::Face, $first->check_in_method);
    }

    public function test_visitor_cannot_have_two_active_visits(): void
    {
        $visitor = Visitor::factory()->create();
        $department = Department::factory()->create();
        $service = app(VisitService::class);

        $service->checkIn($visitor, $department, 'Koordinasi', CheckInMethod::Face);

        $this->expectException(ValidationException::class);

        $service->checkIn($visitor, $department, 'Kunjungan lain', CheckInMethod::Face);
    }

    public function test_department_can_only_serve_one_visitor_at_a_time(): void
    {
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $service = app(VisitService::class);

        $first = $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);
        $second = $service->checkIn(Visitor::factory()->create(), $department, 'B', CheckInMethod::Face);

        $service->start($first, $staff);

        $this->assertSame(VisitStatus::Serving, $first->fresh()->status);
        $this->assertTrue($first->fresh()->servedBy->is($staff));

        $this->expectException(ValidationException::class);

        $service->start($second, $staff);
    }

    public function test_queue_events_are_dispatched(): void
    {
        Event::fake([VisitCheckedIn::class, VisitStatusChanged::class]);

        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $service = app(VisitService::class);
        $visit = $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);

        Event::assertDispatched(VisitCheckedIn::class);

        $service->start($visit, $staff);
        $service->complete($visit->fresh(), $staff);

        Event::assertDispatchedTimes(VisitStatusChanged::class, 2);
    }

    public function test_completing_a_visit_records_the_time(): void
    {
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $service = app(VisitService::class);

        $visit = $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);
        $service->start($visit, $staff);
        $service->complete($visit->fresh(), $staff);

        $completed = $visit->fresh();

        $this->assertSame(VisitStatus::Completed, $completed->status);
        $this->assertNotNull($completed->completed_at);
    }

    public function test_complete_records_who_completed_without_overwriting_the_server(): void
    {
        $department = Department::factory()->create();
        $starter = User::factory()->staff($department)->create();
        $finisher = User::factory()->staff($department)->create();
        $service = app(VisitService::class);

        $visit = $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);
        $service->start($visit, $starter);
        $completed = $service->complete($visit, $finisher);

        $this->assertSame($starter->id, $completed->served_by);
        $this->assertSame($finisher->id, $completed->completed_by);
    }

    public function test_check_in_retries_when_the_queue_number_collides(): void
    {
        $department = Department::factory()->create(['code' => 'HMR']);
        $service = app(VisitService::class);
        $collisions = 0;

        Visit::creating(function () use (&$collisions): void {
            if ($collisions++ < 2) {
                throw new UniqueConstraintViolationException('sqlite', 'insert', [], new \Exception('duplicate'));
            }
        });

        $visit = $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);

        $this->assertSame('HMR-001', $visit->queue_label);
        $this->assertSame(3, $collisions);
    }

    public function test_check_in_gives_up_after_three_collisions(): void
    {
        $department = Department::factory()->create();

        Visit::creating(function (): void {
            throw new UniqueConstraintViolationException('sqlite', 'insert', [], new \Exception('duplicate'));
        });

        $this->expectException(UniqueConstraintViolationException::class);

        app(VisitService::class)->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);
    }

    public function test_queue_number_resets_every_day(): void
    {
        $department = Department::factory()->create(['code' => 'HRS']);
        $service = app(VisitService::class);

        $this->travelTo(now()->setTime(9, 0));
        $service->checkIn(Visitor::factory()->create(), $department, 'A', CheckInMethod::Face);
        $second = $service->checkIn(Visitor::factory()->create(), $department, 'B', CheckInMethod::Face);

        $this->travelTo(now()->addDay());
        $nextDay = $service->checkIn(Visitor::factory()->create(), $department, 'C', CheckInMethod::Face);

        $this->assertSame('HRS-002', $second->queue_label);
        $this->assertSame('HRS-001', $nextDay->queue_label);
    }
}
