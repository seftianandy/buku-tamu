<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            DepartmentSeeder::class,
            SettingSeeder::class,
            AdminSeeder::class,
        ]);

        // Akun demo hanya otomatis di luar produksi. Di produksi jalankan manual:
        // php artisan db:seed --class=UserSeeder
        if (! app()->isProduction()) {
            $this->call(UserSeeder::class);
        }
    }
}
