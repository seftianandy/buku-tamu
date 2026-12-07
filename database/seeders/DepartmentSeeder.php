<?php

namespace Database\Seeders;

use App\Models\Department;
use Illuminate\Database\Seeder;

class DepartmentSeeder extends Seeder
{
    /**
     * Pos/departemen awal. Aman dijalankan berulang.
     */
    public function run(): void
    {
        foreach ([
            ['code' => 'HMR', 'name' => 'Humas'],
            ['code' => 'UMM', 'name' => 'Umum'],
        ] as $department) {
            Department::query()->firstOrCreate(
                ['code' => $department['code']],
                ['name' => $department['name'], 'is_active' => true],
            );
        }
    }
}
