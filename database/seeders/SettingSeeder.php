<?php

namespace Database\Seeders;

use App\Models\Setting;
use App\Services\SettingsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;

class SettingSeeder extends Seeder
{
    /**
     * Nilai awal konfigurasi. Hanya mengisi yang belum ada, tidak menimpa perubahan admin.
     * Token printer dan kunci kiosk sengaja tidak dibuat di sini; admin membuatnya di halaman Konfigurasi.
     */
    public function run(): void
    {
        foreach ([
            'institution_name' => 'Buku Tamu',
            'ticket_return_seconds' => '8',
            'face_threshold' => '0.5',
        ] as $key => $value) {
            Setting::query()->firstOrCreate(['key' => $key], ['value' => $value, 'is_secret' => false]);
        }

        Cache::forget(SettingsService::CACHE_KEY);
    }
}
