<?php

namespace Tests\Feature;

use App\Enums\VisitStatus;
use App\Events\QueueUpdated;
use App\Events\VisitCalled;
use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class QueueCallTest extends TestCase
{
    use RefreshDatabase;

    public function test_starting_a_visit_calls_the_number(): void
    {
        Event::fake([VisitCalled::class, QueueUpdated::class]);
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $visit = Visit::factory()->create(['department_id' => $department->id]);

        $this->actingAs($staff)->post(route('queue.start', $visit))->assertRedirect();

        $visit->refresh();
        $this->assertSame(VisitStatus::Serving, $visit->status);
        $this->assertSame(1, $visit->call_count);
        $this->assertNotNull($visit->last_called_at);
        Event::assertDispatched(VisitCalled::class, fn (VisitCalled $event) => $event->visit->is($visit));
        Event::assertDispatched(QueueUpdated::class);
    }

    public function test_staff_can_recall_a_serving_visit(): void
    {
        Event::fake([VisitCalled::class, QueueUpdated::class]);
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $visit = Visit::factory()->create([
            'department_id' => $department->id,
            'status' => VisitStatus::Serving,
            'call_count' => 1,
        ]);

        $this->actingAs($staff)->post(route('queue.recall', $visit))->assertRedirect();

        $this->assertSame(2, $visit->fresh()->call_count);
        Event::assertDispatched(VisitCalled::class);
    }

    public function test_recall_is_rejected_unless_the_visit_is_serving(): void
    {
        Event::fake([VisitCalled::class]);
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $visit = Visit::factory()->create(['department_id' => $department->id]);

        $this->actingAs($staff)->post(route('queue.recall', $visit))->assertSessionHasErrors('visit');

        Event::assertNotDispatched(VisitCalled::class);
    }

    public function test_staff_cannot_recall_visits_of_another_department(): void
    {
        $staff = User::factory()->staff(Department::factory()->create())->create();
        $visit = Visit::factory()->create(['status' => VisitStatus::Serving]);

        $this->actingAs($staff)->post(route('queue.recall', $visit))->assertForbidden();
    }

    public function test_called_event_only_exposes_queue_data(): void
    {
        $visit = Visit::factory()->create(['call_count' => 1]);

        $payload = (new VisitCalled($visit))->broadcastWith();

        $this->assertSame($visit->queue_label, $payload['queue_label']);
        $this->assertArrayNotHasKey('visitor', $payload);
        $this->assertSame('display', (new VisitCalled($visit))->broadcastOn()[0]->name);
    }
}
