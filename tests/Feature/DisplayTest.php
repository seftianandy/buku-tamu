<?php

namespace Tests\Feature;

use App\Enums\VisitStatus;
use App\Models\Advertisement;
use App\Models\Department;
use App\Models\Visit;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DisplayTest extends TestCase
{
    use RefreshDatabase;

    public function test_display_data_reports_whether_voice_is_enabled(): void
    {
        $this->getJson(route('display.data'))->assertJsonPath('voice_enabled', true);

        app(SettingsService::class)->set('voice_enabled', '0');

        $this->getJson(route('display.data'))->assertJsonPath('voice_enabled', false);
    }

    public function test_display_page_is_public(): void
    {
        $this->get(route('display'))->assertOk();
    }

    public function test_display_data_lists_active_departments_with_queue_numbers_only(): void
    {
        $humas = Department::factory()->create(['code' => 'HMR', 'name' => 'Humas']);
        Department::factory()->create(['code' => 'OFF', 'name' => 'Nonaktif', 'is_active' => false]);

        Visit::factory()->create([
            'department_id' => $humas->id,
            'queue_number' => 1,
            'status' => VisitStatus::Serving,
            'last_called_at' => now(),
            'call_count' => 1,
        ]);
        Visit::factory()->count(2)->sequence(['queue_number' => 2], ['queue_number' => 3])
            ->create(['department_id' => $humas->id]);
        Visit::factory()->create([
            'department_id' => $humas->id,
            'queue_number' => 9,
            'visit_date' => now()->subDay()->toDateString(),
        ]);

        $response = $this->getJson(route('display.data'))->assertOk();

        $response->assertJsonCount(1, 'departments')
            ->assertJsonPath('departments.0.name', 'Humas')
            ->assertJsonPath('departments.0.current.queue_label', 'HMR-001')
            ->assertJsonPath('departments.0.current.is_serving', true)
            ->assertJsonPath('departments.0.waiting_count', 2)
            ->assertJsonPath('departments.0.waiting.0', 'HMR-002');

        $this->assertStringNotContainsString('phone', $response->getContent());
        $this->assertStringNotContainsString('visitor', $response->getContent());
    }

    public function test_only_active_advertisements_are_listed_in_order(): void
    {
        Advertisement::factory()->create(['title' => 'Kedua', 'sort_order' => 2]);
        Advertisement::factory()->create(['title' => 'Pertama', 'sort_order' => 1]);
        Advertisement::factory()->create(['title' => 'Mati', 'is_active' => false]);

        $this->getJson(route('display.data'))
            ->assertJsonCount(2, 'advertisements')
            ->assertJsonPath('advertisements.0.title', 'Pertama');
    }

    public function test_advertisement_file_is_served_only_when_active(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('advertisements/a.jpg', 'binary');

        $active = Advertisement::factory()->create(['path' => 'advertisements/a.jpg']);
        $inactive = Advertisement::factory()->create(['path' => 'advertisements/a.jpg', 'is_active' => false]);

        $this->get(route('display.ads.file', $active))->assertOk();
        $this->get(route('display.ads.file', $inactive))->assertNotFound();
    }
}
