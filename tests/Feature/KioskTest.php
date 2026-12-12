<?php

namespace Tests\Feature;

use App\Models\Advertisement;
use App\Models\Department;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class KioskTest extends TestCase
{
    use RefreshDatabase;

    private function descriptor(float $value = 0.1): array
    {
        return array_fill(0, 128, $value);
    }

    public function test_recognition_matches_a_registered_face(): void
    {
        $visitor = Visitor::factory()->create([
            'name' => 'Siti',
            'face_descriptors' => [$this->descriptor(0.1)],
        ]);

        $response = $this->postJson(route('kiosk.recognize'), [
            'descriptor' => $this->descriptor(0.1),
        ]);

        $response->assertOk()
            ->assertJsonPath('matched', true)
            ->assertJsonPath('visitor.name', 'Siti');

        $this->assertSame($visitor->id, session('kiosk.visitor_id'));
    }

    public function test_recognition_returns_no_match_for_unknown_face(): void
    {
        Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);

        $response = $this->postJson(route('kiosk.recognize'), [
            'descriptor' => $this->descriptor(0.9),
        ]);

        $response->assertOk()->assertJsonPath('matched', false);
        $this->assertNull(session('kiosk.visitor_id'));
    }

    public function test_new_visitor_registration_creates_visitor_and_waiting_visit(): void
    {
        Storage::fake('local');
        $department = Department::factory()->create(['code' => 'HMR', 'is_active' => true]);

        $response = $this->post(route('kiosk.register'), [
            'name' => 'Budi',
            'phone' => '081234567890',
            'origin' => 'PT Contoh',
            'address' => 'Jl. Merdeka',
            'email' => 'budi@example.com',
            'notes' => 'Test',
            'purpose' => 'Koordinasi',
            'department_id' => $department->id,
            'consent' => '1',
            'face_descriptors' => json_encode([
                $this->descriptor(0.2),
                $this->descriptor(0.21),
                $this->descriptor(0.22),
            ]),
            'photo' => UploadedFile::fake()->image('face.jpg', 640, 480),
        ]);

        $response->assertCreated()
            ->assertJsonPath('visit.queue_label', 'HMR-001')
            ->assertJsonPath('visit.status', 'waiting');

        $visitor = Visitor::query()->where('phone', '081234567890')->firstOrFail();

        $this->assertCount(3, $visitor->face_descriptors);
        $this->assertNotNull($visitor->photo_path);
        $this->assertNotNull($visitor->consent_at);
        Storage::disk('local')->assertExists($visitor->photo_path);
    }

    public function test_registration_rejects_a_face_that_is_already_registered(): void
    {
        Storage::fake('local');
        $department = Department::factory()->create(['is_active' => true]);
        Visitor::factory()->create([
            'face_descriptors' => [$this->descriptor(0.2)],
        ]);

        $response = $this->post(route('kiosk.register'), [
            'name' => 'Palsu',
            'phone' => '081200000000',
            'origin' => 'PT Lain',
            'purpose' => 'Koordinasi',
            'department_id' => $department->id,
            'consent' => '1',
            'face_descriptors' => json_encode([
                $this->descriptor(0.2),
                $this->descriptor(0.2),
                $this->descriptor(0.2),
            ]),
            'photo' => UploadedFile::fake()->image('face.jpg', 640, 480),
        ]);

        $response->assertStatus(409);
        $this->assertDatabaseMissing('visitors', ['name' => 'Palsu']);
    }

    public function test_check_in_uses_the_recognized_session(): void
    {
        $visitor = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);
        $department = Department::factory()->create(['code' => 'HMR']);

        $this->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor(0.1)])
            ->assertOk();

        $response = $this->postJson(route('kiosk.check-in'), [
            'purpose' => 'Audiensi',
            'department_id' => $department->id,
        ]);

        $response->assertCreated()
            ->assertJsonPath('visit.queue_label', 'HMR-001')
            ->assertJsonPath('visit.visitor.name', $visitor->name);
    }

    public function test_check_in_requires_a_recent_recognition(): void
    {
        $department = Department::factory()->create();

        $response = $this->postJson(route('kiosk.check-in'), [
            'purpose' => 'Audiensi',
            'department_id' => $department->id,
        ]);

        $response->assertStatus(409);
    }

    public function test_status_page_and_polling_use_the_public_token(): void
    {
        $visit = Visit::factory()->create([
            'queue_label' => 'HMR-001',
        ]);

        $this->get(route('kiosk.status', $visit->public_token))->assertOk();

        $this->getJson(route('kiosk.status.data', $visit->public_token))
            ->assertOk()
            ->assertJsonPath('queue_label', 'HMR-001')
            ->assertJsonMissingPath('visitor.phone');
    }

    public function test_active_visit_blocks_a_second_check_in(): void
    {
        $visitor = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);
        $department = Department::factory()->create();
        Visit::factory()->create([
            'visitor_id' => $visitor->id,
            'department_id' => $department->id,
        ]);

        $this->postJson(route('kiosk.recognize'), ['descriptor' => $this->descriptor(0.1)]);

        $this->postJson(route('kiosk.check-in'), [
            'purpose' => 'Lagi',
            'department_id' => $department->id,
        ])->assertStatus(409);

        $this->assertSame(1, Visit::query()->where('visitor_id', $visitor->id)->count());
    }

    public function test_kiosk_pages_render_with_the_vue_root_view(): void
    {
        $visit = Visit::factory()->create();

        $this->get(route('kiosk'))
            ->assertOk()
            ->assertViewIs('kiosk')
            ->assertInertia(fn (AssertableInertia $page) => $page->component('kiosk/index'));

        $this->get(route('kiosk.status', $visit->public_token))
            ->assertOk()
            ->assertViewIs('kiosk')
            ->assertInertia(fn (AssertableInertia $page) => $page->component('kiosk/status'));
    }

    public function test_kiosk_receives_screensaver_settings_and_only_active_advertisements(): void
    {
        app(SettingsService::class)->set('kiosk_screensaver_seconds', 45);
        $second = Advertisement::factory()->create(['title' => 'Kedua', 'sort_order' => 2]);
        $first = Advertisement::factory()->create(['title' => 'Pertama', 'sort_order' => 1]);
        Advertisement::factory()->create(['title' => 'Nonaktif', 'is_active' => false]);

        $this->get(route('kiosk'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('kiosk/index')
                ->where('screensaverSeconds', 45)
                ->has('institution')
                ->has('advertisements', 2)
                ->where('advertisements.0.id', $first->id)
                ->where('advertisements.0.url', route('display.ads.file', $first, absolute: false))
                ->where('advertisements.1.id', $second->id));
    }

    public function test_admin_pages_keep_the_react_root_view(): void
    {
        $this->get(route('login'))->assertOk()->assertViewIs('app');
    }

    public function test_inertia_visits_to_the_kiosk_force_a_full_page_load(): void
    {
        $this->get(route('kiosk'), ['X-Inertia' => 'true'])
            ->assertStatus(409)
            ->assertHeader('X-Inertia-Location', route('kiosk'));
    }
}
