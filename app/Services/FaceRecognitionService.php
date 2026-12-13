<?php

namespace App\Services;

use App\Jobs\WarmFaceIndex;
use App\Models\Visitor;
use Illuminate\Support\Facades\Cache;
use InvalidArgumentException;

class FaceRecognitionService
{
    public const INDEX_CACHE_KEY = 'guestbook.face-index';

    /**
     * @param  array<int, array<int, int|float>>  $descriptors
     */
    public function match(array $descriptors): ?Visitor
    {
        foreach ($descriptors as $descriptor) {
            $this->assertDescriptor($descriptor);
        }

        $threshold = app(SettingsService::class)->faceThreshold();
        $limit = $threshold ** 2;
        $bestVisitorId = null;
        $probes = array_map(fn (array $descriptor): array => array_values($descriptor), $descriptors);

        foreach ($this->index() as $visitorId => $stored) {
            foreach ($stored as $packed) {
                $candidate = unpack('g*', (string) base64_decode($packed));

                if (! is_array($candidate) || count($candidate) !== 128) {
                    continue;
                }

                foreach ($probes as $probe) {
                    $sum = 0.0;

                    for ($index = 0; $index < 128; $index++) {
                        $sum += ($candidate[$index + 1] - $probe[$index]) ** 2;

                        if ($sum > $limit) {
                            continue 2;
                        }
                    }

                    if ($bestVisitorId === null || $sum < $limit) {
                        $limit = $sum;
                        $bestVisitorId = $visitorId;
                    }
                }
            }
        }

        if ($bestVisitorId === null) {
            return null;
        }

        return Visitor::query()->select(['id', 'name', 'origin'])->find($bestVisitorId);
    }

    /**
     * Makes sure the face index is cached.
     *
     * @return int Number of visitors in the index.
     */
    public function warmIndex(): int
    {
        return count($this->index());
    }

    /**
     * Drops the cached index and rebuilds it once the response has been sent.
     */
    public static function forgetIndex(): void
    {
        Cache::forget(self::INDEX_CACHE_KEY);

        WarmFaceIndex::dispatchAfterResponse();
    }

    /**
     * Indeks descriptor semua tamu (didekripsi sekali, disimpan ringkas di cache).
     *
     * @return array<int, array<int, string>>
     */
    private function index(): array
    {
        return Cache::rememberForever(self::INDEX_CACHE_KEY, function (): array {
            $index = [];

            Visitor::query()
                ->select(['id', 'face_descriptors'])
                ->whereNotNull('face_descriptors')
                ->cursor()
                ->each(function (Visitor $visitor) use (&$index): void {
                    foreach ($visitor->face_descriptors as $descriptor) {
                        if (count($descriptor) === 128) {
                            $index[$visitor->id][] = base64_encode(pack('g*', ...array_map('floatval', $descriptor)));
                        }
                    }
                });

            return $index;
        });
    }

    /**
     * @param  array<int, int|float>  $a
     * @param  array<int, int|float>  $b
     */
    public function distance(array $a, array $b): float
    {
        $this->assertDescriptor($a);
        $this->assertDescriptor($b);

        $sum = 0.0;

        for ($index = 0; $index < 128; $index++) {
            $sum += ($a[$index] - $b[$index]) ** 2;
        }

        return sqrt($sum);
    }

    /**
     * @param  array<int, mixed>  $descriptor
     */
    private function assertDescriptor(array $descriptor): void
    {
        if (count($descriptor) !== 128) {
            throw new InvalidArgumentException('Face descriptor must contain 128 values.');
        }

        foreach ($descriptor as $value) {
            if (! is_int($value) && ! is_float($value)) {
                throw new InvalidArgumentException('Face descriptor values must be numeric.');
            }

            if (! is_finite((float) $value)) {
                throw new InvalidArgumentException('Face descriptor values must be finite.');
            }
        }
    }
}
