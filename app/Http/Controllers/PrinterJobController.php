<?php

namespace App\Http\Controllers;

use App\Enums\PrintJobStatus;
use App\Enums\VisitStatus;
use App\Models\PrintJob;
use App\Models\Visit;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class PrinterJobController extends Controller
{
    public const LAST_SEEN_CACHE_KEY = 'printer-agent.last-seen';

    public function next(): JsonResponse
    {
        Cache::put(self::LAST_SEEN_CACHE_KEY, now()->toIso8601String(), now()->addDay());

        $maxAttempts = (int) config('guestbook.printer.max_attempts');
        $staleBefore = now()->subSeconds((int) config('guestbook.printer.stale_after_seconds'));

        PrintJob::query()
            ->where('status', PrintJobStatus::Printing)
            ->where('claimed_at', '<', $staleBefore)
            ->where('attempts', '>=', $maxAttempts)
            ->update(['status' => PrintJobStatus::Failed, 'error' => 'Agent tidak merespons.']);

        $job = DB::transaction(function () use ($staleBefore, $maxAttempts): ?PrintJob {
            $job = PrintJob::query()
                ->where(function ($query) use ($staleBefore, $maxAttempts): void {
                    $query->where('status', PrintJobStatus::Pending)
                        ->orWhere(function ($query) use ($staleBefore, $maxAttempts): void {
                            $query->where('status', PrintJobStatus::Printing)
                                ->where('claimed_at', '<', $staleBefore)
                                ->where('attempts', '<', $maxAttempts);
                        });
                })
                ->orderBy('id')
                ->lockForUpdate()
                ->first();

            $job?->forceFill([
                'status' => PrintJobStatus::Printing,
                'attempts' => $job->attempts + 1,
                'claimed_at' => now(),
            ])->save();

            return $job;
        });

        if (! $job) {
            return response()->json(null, 204);
        }

        return response()->json($this->payload($job->load(['visit.department'])));
    }

    public function ack(Request $request, PrintJob $printJob): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:printed,failed'],
            'error' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($data['status'] === 'printed') {
            $printJob->forceFill([
                'status' => PrintJobStatus::Printed,
                'printed_at' => now(),
                'error' => null,
            ])->save();
        } else {
            $canRetry = $printJob->attempts < (int) config('guestbook.printer.max_attempts');

            $printJob->forceFill([
                'status' => $canRetry ? PrintJobStatus::Pending : PrintJobStatus::Failed,
                'error' => $data['error'] ?? 'Gagal mencetak.',
            ])->save();
        }

        return response()->json(['status' => $printJob->status->value]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(PrintJob $job): array
    {
        $visit = $job->visit;

        $waitingAhead = Visit::query()
            ->where('department_id', $visit->department_id)
            ->whereDate('visit_date', $visit->visit_date->toDateString())
            ->where('status', VisitStatus::Waiting)
            ->where('queue_number', '<', $visit->queue_number)
            ->count();

        return [
            'id' => $job->id,
            'institution' => app(SettingsService::class)->institutionName(),
            'queue_label' => $visit->queue_label,
            'queue_number' => $visit->queue_number,
            'department' => $visit->department->name,
            'checked_in_at' => $visit->checked_in_at->toIso8601String(),
            'printed_at' => now()->format('d/m/Y H:i'),
            'waiting_ahead' => $waitingAhead,
        ];
    }
}
