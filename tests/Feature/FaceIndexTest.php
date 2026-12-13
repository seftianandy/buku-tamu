<?php

namespace Tests\Feature;

use App\Jobs\WarmFaceIndex;
use App\Models\Visitor;
use App\Services\FaceRecognitionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class FaceIndexTest extends TestCase
{
    use RefreshDatabase;

    private function descriptor(float $value): array
    {
        return array_fill(0, 128, $value);
    }

    public function test_new_visitor_is_found_after_the_index_was_built(): void
    {
        $service = app(FaceRecognitionService::class);

        $this->assertNull($service->match([$this->descriptor(0.1)]));
        $this->assertTrue(Cache::has(FaceRecognitionService::INDEX_CACHE_KEY));

        $visitor = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);

        $this->assertSame($visitor->id, $service->match([$this->descriptor(0.1)])?->id);
    }

    public function test_deleted_and_reset_visitors_are_no_longer_matched(): void
    {
        $service = app(FaceRecognitionService::class);
        $deleted = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);
        $reset = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.9)]]);

        $this->assertSame($deleted->id, $service->match([$this->descriptor(0.1)])?->id);
        $this->assertSame($reset->id, $service->match([$this->descriptor(0.9)])?->id);

        $deleted->delete();
        $reset->forceFill(['face_descriptors' => []])->save();

        $this->assertNull($service->match([$this->descriptor(0.1)]));
        $this->assertNull($service->match([$this->descriptor(0.9)]));
    }

    public function test_nearest_visitor_wins_and_far_visitors_are_ignored(): void
    {
        $near = Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.100)]]);
        Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.104)]]);
        Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.800)]]);

        $matched = app(FaceRecognitionService::class)->match([$this->descriptor(0.101)]);

        $this->assertSame($near->id, $matched?->id);
        $this->assertNull(app(FaceRecognitionService::class)->match([$this->descriptor(0.5)]));
    }

    public function test_threshold_comes_from_configuration(): void
    {
        Visitor::factory()->create(['face_descriptors' => [$this->descriptor(0.1)]]);
        $probe = $this->descriptor(0.1);
        $probe[0] = 0.1 + 0.45;

        config(['guestbook.face.threshold' => 0.4]);
        $this->assertNull(app(FaceRecognitionService::class)->match([$probe]));

        config(['guestbook.face.threshold' => 0.5]);
        $this->assertNotNull(app(FaceRecognitionService::class)->match([$probe]));
    }

    public function test_warm_command_builds_the_index_and_fresh_rebuilds_it(): void
    {
        Visitor::factory()->count(2)->create(['face_descriptors' => [$this->descriptor(0.2)]]);
        Cache::forget(FaceRecognitionService::INDEX_CACHE_KEY);

        $this->artisan('faces:warm')
            ->expectsOutputToContain('Indeks wajah siap: 2 tamu')
            ->assertSuccessful();
        $this->assertTrue(Cache::has(FaceRecognitionService::INDEX_CACHE_KEY));

        Cache::put(FaceRecognitionService::INDEX_CACHE_KEY, [], 60);
        $this->artisan('faces:warm', ['--fresh' => true])
            ->expectsOutputToContain('2 tamu')
            ->assertSuccessful();
    }

    public function test_invalidating_the_index_queues_a_rebuild_after_the_response(): void
    {
        Bus::fake();

        FaceRecognitionService::forgetIndex();

        Bus::assertDispatchedAfterResponse(WarmFaceIndex::class);
    }
}
