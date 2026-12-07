<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Database\Seeders\AdminSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_seeder_creates_a_verified_admin_with_configured_credentials(): void
    {
        config()->set('guestbook.seed_admin.name', 'Super Admin');
        config()->set('guestbook.seed_admin.email', 'superadmin@buku-tamu.com');
        config()->set('guestbook.seed_admin.password', 'Zaq1!Xsw2@');

        $this->seed(AdminSeeder::class);

        $admin = User::query()->where('email', 'superadmin@buku-tamu.com')->sole();

        $this->assertSame('Super Admin', $admin->name);
        $this->assertSame(UserRole::Admin, $admin->role);
        $this->assertNull($admin->department_id);
        $this->assertNotNull($admin->email_verified_at);
        $this->assertTrue(Hash::check('Zaq1!Xsw2@', $admin->password));
    }

    public function test_admin_seeder_is_idempotent_and_updates_the_password(): void
    {
        User::factory()->create(['email' => 'superadmin@buku-tamu.com']);

        config()->set('guestbook.seed_admin.name', 'Super Admin');
        config()->set('guestbook.seed_admin.email', 'superadmin@buku-tamu.com');
        config()->set('guestbook.seed_admin.password', 'Zaq1!Xsw2@');

        $this->seed(AdminSeeder::class);

        $admin = User::query()->where('email', 'superadmin@buku-tamu.com')->sole();

        $this->assertSame(UserRole::Admin, $admin->role);
        $this->assertTrue(Hash::check('Zaq1!Xsw2@', $admin->password));
    }
}
