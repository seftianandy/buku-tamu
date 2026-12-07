<?php

namespace Tests\Unit;

use App\Models\Visitor;
use App\Services\FaceRecognitionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

class FaceRecognitionServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_distance_is_zero_for_identical_descriptors(): void
    {
        $service = new FaceRecognitionService;
        $descriptor = array_fill(0, 128, 0.1);

        $this->assertSame(0.0, $service->distance($descriptor, $descriptor));
    }

    public function test_distance_grows_with_descriptor_difference(): void
    {
        $service = new FaceRecognitionService;
        $a = array_fill(0, 128, 0.0);
        $b = array_fill(0, 128, 0.0);
        $b[0] = 0.6;

        $this->assertEqualsWithDelta(0.6, $service->distance($a, $b), 0.000001);
    }

    public function test_match_returns_the_nearest_visitor_within_threshold(): void
    {
        $visitor = Visitor::factory()->create([
            'face_descriptors' => [array_fill(0, 128, 0.2)],
        ]);
        Visitor::factory()->create([
            'face_descriptors' => [array_fill(0, 128, 0.9)],
        ]);

        $service = new FaceRecognitionService;
        $probe = array_fill(0, 128, 0.2);

        $this->assertTrue($service->match([$probe])->is($visitor));
    }

    public function test_match_returns_null_when_distance_exceeds_threshold(): void
    {
        Visitor::factory()->create([
            'face_descriptors' => [array_fill(0, 128, 0.0)],
        ]);

        $service = new FaceRecognitionService;
        $probe = array_fill(0, 128, 0.0);
        $probe[0] = 0.6;

        $this->assertNull($service->match([$probe]));
    }

    public function test_match_uses_the_best_sample(): void
    {
        $visitor = Visitor::factory()->create([
            'face_descriptors' => [
                array_fill(0, 128, 0.9),
                array_fill(0, 128, 0.1),
            ],
        ]);

        $service = new FaceRecognitionService;

        $this->assertTrue($service->match([array_fill(0, 128, 0.1)])->is($visitor));
    }

    public function test_invalid_descriptor_is_rejected(): void
    {
        $service = new FaceRecognitionService;

        $this->expectException(InvalidArgumentException::class);

        $service->match([[0.1, 0.2]]);
    }
}
