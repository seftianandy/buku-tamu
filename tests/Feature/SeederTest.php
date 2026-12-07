<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Department;
use App\Models\Setting;
use App\Models\User;
use App\Models\Visitor;
use App\Services\SettingsService;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_seeder_creates_departments_one_admin_and_staff_per_department(): void
    {
        $this->seed(UserSeeder::class);

        $this->assertSame(2, Department::query()->count());
        $this->assertSame(1, User::query()->where('role', UserRole::Admin)->count());
        $this->assertSame(4, User::query()->where('role', UserRole::Staff)->count());

        $admin = User::query()->where('email', 'admin@buku-tamu.test')->sole();
        $this->assertNull($admin->department_id);
        $this->assertNotNull($admin->email_verified_at);
        $this->assertTrue(Hash::check('password', $admin->password));

        $humas = Department::query()->where('code', 'HMR')->sole();
        $this->assertSame(2, User::query()->where('department_id', $humas->id)->count());
    }

    public function test_seeders_never_create_visitors(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(0, Visitor::query()->count());
        $this->assertGreaterThan(0, User::query()->count());
    }

    public function test_user_seeder_is_idempotent_and_uses_the_configured_password(): void
    {
        config(['guestbook.seed_users.password' => 'Rahasia-123']);

        $this->seed(UserSeeder::class);
        $this->seed(UserSeeder::class);

        $this->assertSame(5, User::query()->count());
        $this->assertTrue(Hash::check('Rahasia-123', User::query()->where('email', 'admin@buku-tamu.test')->value('password')));
    }

    public function test_demo_users_are_skipped_in_production_but_required_data_is_seeded(): void
    {
        $this->app['env'] = 'production';
        config(['guestbook.seed_admin.email' => null, 'guestbook.seed_admin.password' => null]);

        $this->app->make(DatabaseSeeder::class)->run();

        $this->assertSame(2, Department::query()->count());
        $this->assertSame(0, User::query()->count());
        $this->assertSame(3, Setting::query()->count());
    }

    public function test_setting_seeder_does_not_override_admin_changes(): void
    {
        app(SettingsService::class)->set('institution_name', 'Dinas Contoh');

        $this->seed(DatabaseSeeder::class);

        $this->assertSame('Dinas Contoh', app(SettingsService::class)->institutionName());
    }
}
