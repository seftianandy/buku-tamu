<?php

namespace App\Jobs;

use App\Services\FaceRecognitionService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Rebuilds the face index right after it was invalidated, so the next kiosk
 * scan does not pay for decrypting every visitor's descriptors.
 */
class WarmFaceIndex implements ShouldQueue
{
    use Queueable;

    public function handle(FaceRecognitionService $faces): void
    {
        $faces->warmIndex();
    }
}
