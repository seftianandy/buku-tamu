<?php

namespace App\Console\Commands;

use App\Services\FaceRecognitionService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('faces:warm {--fresh : Bangun ulang indeks dari database meskipun cache masih ada}')]
#[Description('Panaskan cache indeks wajah agar pemindaian pertama di kiosk tidak lambat')]
class WarmFaceIndexCommand extends Command
{
    public function handle(FaceRecognitionService $faces): int
    {
        if ($this->option('fresh')) {
            FaceRecognitionService::forgetIndex();
        }

        $started = microtime(true);
        $visitors = $faces->warmIndex();

        $this->info(sprintf(
            'Indeks wajah siap: %d tamu (%d ms).',
            $visitors,
            (int) round((microtime(true) - $started) * 1000),
        ));

        return self::SUCCESS;
    }
}
