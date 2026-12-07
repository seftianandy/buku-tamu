<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Department;
use App\Models\User;
use Illuminate\Database\Seeder;

class UserSeeder extends Seeder
{
    /**
     * Akun admin dan staf contoh (tanpa akun tamu, tamu mendaftar lewat kiosk).
     *
     * Kata sandi diatur lewat SEED_USER_PASSWORD (bawaan: "password").
     * Ganti kata sandi akun ini sebelum dipakai di lingkungan produksi.
     */
    public function run(): void
    {
        $this->call(DepartmentSeeder::class);

        $password = (string) config('guestbook.seed_users.password');

        User::query()->updateOrCreate(
            ['email' => 'admin@bukutamu.id'],
            [
                'name' => 'Admin',
                'password' => $password,
                'role' => UserRole::Admin,
                'department_id' => null,
                'email_verified_at' => now(),
            ],
        );

        $staff = [
            'HMR' => [
                ['name' => 'Staf Humas 1', 'email' => 'staf.humas1@bukutamu.id'],
                ['name' => 'Staf Humas 2', 'email' => 'staf.humas2@bukutamu.id'],
            ],
            'UMM' => [
                ['name' => 'Staf Umum 1', 'email' => 'staf.umum1@bukutamu.id'],
                ['name' => 'Staf Umum 2', 'email' => 'staf.umum2@bukutamu.id'],
            ],
        ];

        foreach ($staff as $code => $members) {
            $department = Department::query()->where('code', $code)->firstOrFail();

            foreach ($members as $member) {
                User::query()->updateOrCreate(
                    ['email' => $member['email']],
                    [
                        'name' => $member['name'],
                        'password' => $password,
                        'role' => UserRole::Staff,
                        'department_id' => $department->id,
                        'email_verified_at' => now(),
                    ],
                );
            }
        }
    }
}
