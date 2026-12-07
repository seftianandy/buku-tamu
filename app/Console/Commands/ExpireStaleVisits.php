<?php

namespace App\Console\Commands;

use App\Enums\VisitStatus;
use App\Events\QueueUpdated;
use App\Models\Visit;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('visits:expire-stale')]
#[Description('Tandai kunjungan menunggu/dilayani dari hari sebelumnya sebagai kedaluwarsa')]
class ExpireStaleVisits extends Command
{
    public function handle(): int
    {
        $expired = Visit::query()
            ->whereDate('visit_date', '<', now()->toDateString())
            ->whereIn('status', [VisitStatus::Waiting, VisitStatus::Serving])
            ->update(['status' => VisitStatus::Expired, 'updated_at' => now()]);

        if ($expired > 0) {
            QueueUpdated::dispatch();
        }

        $this->info("{$expired} kunjungan ditandai kedaluwarsa.");

        return self::SUCCESS;
    }
}
