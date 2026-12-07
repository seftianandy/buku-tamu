<?php

namespace App\Http\Controllers;

use App\Enums\VisitStatus;
use App\Models\Advertisement;
use App\Models\Department;
use App\Models\Visit;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class DisplayController extends Controller
{
    public function index(SettingsService $settings): Response
    {
        return Inertia::render('display/index', [
            'initial' => $this->payload($settings),
            'institution' => $settings->institutionName(),
        ]);
    }

    public function data(SettingsService $settings): JsonResponse
    {
        return response()->json($this->payload($settings));
    }

    public function advertisementFile(Advertisement $advertisement): BinaryFileResponse
    {
        abort_unless($advertisement->is_active, 404);

        $disk = Storage::disk('local');

        abort_unless($disk->exists($advertisement->path), 404);

        return response()->file($disk->path($advertisement->path), [
            'Cache-Control' => 'public, max-age=3600',
        ]);
    }

    /**
     * Data layar ruang tunggu. Hanya nomor antrean, tanpa data pribadi tamu.
     *
     * @return array<string, mixed>
     */
    private function payload(SettingsService $settings): array
    {
        $today = now()->toDateString();

        $visits = Visit::query()
            ->whereDate('visit_date', $today)
            ->whereIn('status', [VisitStatus::Waiting, VisitStatus::Serving, VisitStatus::Completed])
            ->orderBy('queue_number')
            ->get(['id', 'department_id', 'queue_number', 'queue_label', 'status', 'last_called_at'])
            ->groupBy('department_id');

        $departments = Department::query()
            ->active()
            ->orderBy('name')
            ->get(['id', 'name', 'code'])
            ->map(function (Department $department) use ($visits): array {
                $departmentVisits = $visits->get($department->id, collect());
                $waiting = $departmentVisits->where('status', VisitStatus::Waiting)->values();
                $current = $departmentVisits
                    ->whereNotNull('last_called_at')
                    ->sortByDesc('last_called_at')
                    ->first();

                return [
                    'id' => $department->id,
                    'name' => $department->name,
                    'code' => $department->code,
                    'current' => $current ? [
                        'queue_label' => $current->queue_label,
                        'is_serving' => $current->status === VisitStatus::Serving,
                    ] : null,
                    'waiting' => $waiting->take(5)->pluck('queue_label')->values(),
                    'waiting_count' => $waiting->count(),
                ];
            })
            ->values();

        $advertisements = Advertisement::query()
            ->active()
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (Advertisement $advertisement): array => [
                'id' => $advertisement->id,
                'title' => $advertisement->title,
                'type' => $advertisement->type->value,
                'url' => route('display.ads.file', $advertisement, absolute: false),
                'duration_seconds' => $advertisement->duration_seconds,
            ])
            ->values();

        return [
            'departments' => $departments,
            'advertisements' => $advertisements,
            'voice_enabled' => $settings->voiceEnabled(),
        ];
    }
}
