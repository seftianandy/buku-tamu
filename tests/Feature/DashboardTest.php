<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_the_login_page()
    {
        $response = $this->get(route('dashboard'));
        $response->assertRedirect(route('login'));
    }

    public function test_authenticated_users_can_visit_the_dashboard()
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $response = $this->get(route('dashboard'));
        $response->assertOk();
    }

    public function test_dashboard_charts_default_to_the_current_month(): void
    {
        Carbon::setTestNow('2026-12-15 10:30:00');
        $admin = User::factory()->admin()->create();
        $department = Department::factory()->create();
        Visit::factory()->create(['department_id' => $department->id, 'visit_date' => '2026-12-01', 'queue_number' => 1]);
        Visit::factory()->create(['department_id' => $department->id, 'visit_date' => '2026-12-15', 'queue_number' => 1]);
        Visit::factory()->create(['department_id' => $department->id, 'visit_date' => '2026-12-15', 'queue_number' => 2]);
        Visit::factory()->create(['department_id' => $department->id, 'visit_date' => '2026-11-30', 'queue_number' => 1]);

        $this->actingAs($admin)->get(route('dashboard'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('period', 'month')
                ->where('visitChart.total', 3)
                ->has('visitChart.points', 31)
                ->where('visitChart.points.0', ['label' => '1', 'total' => 1])
                ->where('visitChart.points.14', ['label' => '15', 'total' => 2]));
    }

    public function test_dashboard_chart_buckets_follow_the_selected_period(): void
    {
        Carbon::setTestNow('2026-12-15 10:30:00');
        $admin = User::factory()->admin()->create();
        Visit::factory()->create(['visit_date' => '2026-12-15', 'checked_in_at' => '2026-12-15 09:10:00']);
        Visit::factory()->create(['visit_date' => '2026-03-02', 'checked_in_at' => '2026-03-02 13:00:00']);

        $this->actingAs($admin)->get(route('dashboard', ['period' => 'today']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('visitChart.points', 24)
                ->where('visitChart.points.9', ['label' => '09:00', 'total' => 1])
                ->where('visitChart.total', 1));

        $this->actingAs($admin)->get(route('dashboard', ['period' => 'week']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('visitChart.points', 7)
                ->where('visitChart.points.1.total', 1));

        $this->actingAs($admin)->get(route('dashboard', ['period' => 'year']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('visitChart.points', 12)
                ->where('visitChart.points.2.total', 1)
                ->where('visitChart.points.11.total', 1)
                ->where('visitChart.total', 2));

        $this->actingAs($admin)->get(route('dashboard', ['period' => 'bogus']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('period', 'month'));
    }

    public function test_top_visitors_are_ranked_and_scoped_to_staff_department(): void
    {
        Carbon::setTestNow('2026-12-15 10:30:00');
        $department = Department::factory()->create();
        $otherDepartment = Department::factory()->create();
        $staff = User::factory()->staff($department)->create();
        $frequent = Visitor::factory()->create(['name' => 'Sering Datang']);
        $once = Visitor::factory()->create(['name' => 'Sekali Datang']);
        $elsewhere = Visitor::factory()->create(['name' => 'Pos Lain']);

        foreach (range(1, 3) as $number) {
            Visit::factory()->create(['visitor_id' => $frequent->id, 'department_id' => $department->id, 'queue_number' => $number, 'visit_date' => now()->subDays($number)->toDateString()]);
        }
        Visit::factory()->create(['visitor_id' => $once->id, 'department_id' => $department->id, 'queue_number' => 9]);
        Visit::factory()->create(['visitor_id' => $elsewhere->id, 'department_id' => $otherDepartment->id, 'queue_number' => 1]);

        $this->actingAs($staff)->get(route('dashboard'))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('topVisitors', 2)
                ->where('topVisitors.0.name', 'Sering Datang')
                ->where('topVisitors.0.total', 3)
                ->where('topVisitors.1.name', 'Sekali Datang')
                ->where('topVisitors.1.total', 1));
    }
}
