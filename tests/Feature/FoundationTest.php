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
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FoundationTest extends TestCase
{
    use RefreshDatabase;

    public function test_departments_users_visitors_and_visits_can_be_created(): void
    {
        $department = Department::factory()->create(['name' => 'Humas', 'code' => 'HMR']);

        $admin = User::factory()->admin()->create();
        $staff = User::factory()->staff($department)->create();

        $this->assertSame(UserRole::Admin, $admin->role);
        $this->assertTrue($staff->department->is($department));

        $visitor = Visitor::factory()->create([
            'name' => 'Budi',
            'origin' => 'PT Contoh',
        ]);

        $visit = Visit::factory()->create([
            'visitor_id' => $visitor->id,
            'department_id' => $department->id,
            'purpose' => 'Koordinasi',
            'status' => VisitStatus::Waiting,
            'check_in_method' => CheckInMethod::Face,
        ]);

        $this->assertSame('HMR-001', $visit->queue_label);
        $this->assertSame(VisitStatus::Waiting, $visit->status);
        $this->assertTrue($visit->visitor->is($visitor));
    }

    public function test_face_descriptors_are_encrypted_at_rest(): void
    {
        $visitor = Visitor::factory()->create();

        $raw = DB::table('visitors')->where('id', $visitor->id)->value('face_descriptors');

        $this->assertIsString($raw);
        $this->assertStringNotContainsString('0.123', $raw);
        $this->assertCount(3, $visitor->fresh()->face_descriptors);
    }
}
