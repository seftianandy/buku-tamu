<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthorizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_login_from_the_dashboard(): void
    {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
    }

    public function test_staff_cannot_access_admin_only_pages(): void
    {
        $staff = User::factory()->staff()->create();

        $this->actingAs($staff)->get(route('users.index'))->assertForbidden();
        $this->actingAs($staff)->get(route('departments.index'))->assertForbidden();
        $this->actingAs($staff)->get(route('visitors.index'))->assertForbidden();
    }

    public function test_admin_can_access_admin_only_pages(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->get(route('users.index'))->assertOk();
        $this->actingAs($admin)->get(route('departments.index'))->assertOk();
        $this->actingAs($admin)->get(route('visitors.index'))->assertOk();
    }

    public function test_staff_without_a_department_is_forbidden(): void
    {
        $staff = User::factory()->create([
            'role' => UserRole::Staff,
            'department_id' => null,
        ]);

        $this->actingAs($staff)->get(route('dashboard'))->assertForbidden();
    }

    public function test_staff_can_access_their_department_queue(): void
    {
        $department = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();

        $this->actingAs($staff)->get(route('queue.index'))->assertOk();
        $this->actingAs($staff)->get(route('visits.index'))->assertOk();
    }
}
