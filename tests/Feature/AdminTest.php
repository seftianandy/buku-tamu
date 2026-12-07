<?php

namespace Tests\Feature;

use App\Enums\CheckInMethod;
use App\Enums\UserRole;
use App\Enums\VisitStatus;
use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_counts_are_scoped_for_staff(): void
    {
        Carbon::setTestNow('2026-10-27 10:00:00');

        $department = Department::factory()->create();
        $otherDepartment = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();

        Visit::factory()->create([
            'department_id' => $department->id,
            'queue_number' => 1,
            'status' => VisitStatus::Waiting,
        ]);
        Visit::factory()->create([
            'department_id' => $otherDepartment->id,
            'queue_number' => 1,
            'status' => VisitStatus::Waiting,
        ]);

        $this->actingAs($staff)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('dashboard')
                ->where('stats.today', 1)
                ->where('stats.year', 1)
                ->where('stats.waiting', 1));
    }

    public function test_staff_only_sees_their_department_queue(): void
    {
        $department = Department::factory()->create();
        $otherDepartment = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();

        $ownVisit = Visit::factory()->create([
            'department_id' => $department->id,
            'queue_number' => 1,
        ]);
        Visit::factory()->create([
            'department_id' => $otherDepartment->id,
            'queue_number' => 1,
        ]);

        $this->actingAs($staff)->get(route('queue.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('queue/index')
                ->has('waiting', 1)
                ->where('waiting.0.id', $ownVisit->id));
    }

    public function test_staff_cannot_start_a_visit_from_another_department(): void
    {
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $visit = Visit::factory()->create();

        $this->actingAs($staff)
            ->post(route('queue.start', $visit))
            ->assertForbidden();
    }

    public function test_staff_can_start_and_complete_their_department_visit(): void
    {
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $visit = Visit::factory()->create([
            'department_id' => $department->id,
            'queue_number' => 1,
        ]);

        $this->actingAs($staff)->post(route('queue.start', $visit))->assertRedirect();
        $this->assertSame(VisitStatus::Serving, $visit->fresh()->status);

        $this->actingAs($staff)->post(route('queue.complete', $visit))->assertRedirect();
        $this->assertSame(VisitStatus::Completed, $visit->fresh()->status);
    }

    public function test_admin_can_reset_face_data_and_delete_the_photo(): void
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();
        $visitor = Visitor::factory()->create(['photo_path' => 'visitor-photos/face.jpg']);
        Storage::disk('local')->put($visitor->photo_path, 'photo');

        $this->actingAs($admin)
            ->post(route('visitors.reset-face', $visitor))
            ->assertRedirect();

        $visitor->refresh();

        $this->assertSame([], $visitor->face_descriptors);
        $this->assertNull($visitor->photo_path);
        $this->assertNull($visitor->consent_at);
        Storage::disk('local')->assertMissing('visitor-photos/face.jpg');
    }

    public function test_admin_can_delete_a_visitor_and_their_visit_history(): void
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();
        $visitor = Visitor::factory()->create(['photo_path' => 'visitor-photos/face.jpg']);
        Storage::disk('local')->put($visitor->photo_path, 'photo');
        $visit = Visit::factory()->create(['visitor_id' => $visitor->id]);

        $this->actingAs($admin)
            ->delete(route('visitors.destroy', $visitor))
            ->assertRedirect(route('visitors.index'));

        $this->assertDatabaseMissing('visitors', ['id' => $visitor->id]);
        $this->assertDatabaseMissing('visits', ['id' => $visit->id]);
        Storage::disk('local')->assertMissing('visitor-photos/face.jpg');
    }

    public function test_admin_can_check_in_a_visitor_manually(): void
    {
        $admin = User::factory()->admin()->create();
        $visitor = Visitor::factory()->create();
        $department = Department::factory()->create(['code' => 'HMR']);

        $this->actingAs($admin)->post(route('visitors.check-in', $visitor), [
            'purpose' => 'Manual',
            'department_id' => $department->id,
        ])->assertRedirect();

        $visit = Visit::query()->where('visitor_id', $visitor->id)->firstOrFail();

        $this->assertSame(CheckInMethod::Manual, $visit->check_in_method);
        $this->assertSame($admin->id, $visit->created_by);
        $this->assertSame('HMR-001', $visit->queue_label);
    }

    public function test_visitor_photo_is_admin_only(): void
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();
        $staff = User::factory()->staff()->create();
        $visitor = Visitor::factory()->create(['photo_path' => 'visitor-photos/face.jpg']);
        Storage::disk('local')->put($visitor->photo_path, 'photo');

        $this->actingAs($admin)->get(route('visitors.photo', $visitor))->assertOk();
        $this->actingAs($staff)->get(route('visitors.photo', $visitor))->assertForbidden();
    }

    public function test_visit_export_is_scoped_to_staff_department(): void
    {
        $department = Department::factory()->create(['name' => 'Humas']);
        $otherDepartment = Department::factory()->create(['name' => 'Umum']);
        $staff = User::factory()->staff($department)->create();

        Visit::factory()->create([
            'department_id' => $department->id,
            'queue_number' => 1,
            'purpose' => 'Kunjungan sendiri',
        ]);
        Visit::factory()->create([
            'department_id' => $otherDepartment->id,
            'queue_number' => 1,
            'purpose' => 'Kunjungan lain',
        ]);

        $response = $this->actingAs($staff)->get(route('visits.export'));

        $response->assertOk();
        $this->assertStringContainsString('Kunjungan sendiri', $response->streamedContent());
        $this->assertStringNotContainsString('Kunjungan lain', $response->streamedContent());
    }

    public function test_admin_can_create_a_staff_user(): void
    {
        $admin = User::factory()->admin()->create();
        $department = Department::factory()->create();

        $response = $this->actingAs($admin)->post(route('users.store'), [
            'name' => 'Staff Humas',
            'email' => 'staff@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'role' => UserRole::Staff->value,
            'department_id' => $department->id,
        ])->assertRedirect();

        $response->assertInertiaFlash('toast', [
            'type' => 'success',
            'message' => 'User dibuat.',
        ]);

        $staff = User::query()->where('email', 'staff@example.com')->firstOrFail();

        $this->assertSame(UserRole::Staff, $staff->role);
        $this->assertSame($department->id, $staff->department_id);
        $this->assertNotNull($staff->email_verified_at);
    }

    public function test_last_admin_cannot_be_deleted_or_demoted(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->delete(route('users.destroy', $admin))->assertForbidden();

        $this->actingAs($admin)->patch(route('users.update', $admin), [
            'name' => $admin->name,
            'email' => $admin->email,
            'role' => UserRole::Staff->value,
            'department_id' => Department::factory()->create()->id,
        ])->assertForbidden();
    }

    public function test_department_with_users_cannot_be_deleted(): void
    {
        $admin = User::factory()->admin()->create();
        $department = Department::factory()->create();
        User::factory()->staff($department)->create();

        $this->actingAs($admin)
            ->delete(route('departments.destroy', $department))
            ->assertSessionHasErrors();
    }

    public function test_annual_counts_reset_on_january_first_without_deleting_history(): void
    {
        $admin = User::factory()->admin()->create();
        $visitor = Visitor::factory()->create();
        $department = Department::factory()->create();

        Carbon::setTestNow('2025-12-31 10:00:00');
        Visit::factory()->create([
            'visitor_id' => $visitor->id,
            'department_id' => $department->id,
            'queue_number' => 1,
            'visit_date' => '2025-12-31',
        ]);

        Carbon::setTestNow('2026-01-01 10:00:00');
        Visit::factory()->create([
            'visitor_id' => $visitor->id,
            'department_id' => $department->id,
            'queue_number' => 1,
            'visit_date' => '2026-01-01',
        ]);

        $this->actingAs($admin)->get(route('visitors.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('visitors.data.0.visits_this_year_count', 1));

        $this->assertSame(2, Visit::query()->where('visitor_id', $visitor->id)->count());
    }
}
