<?php

namespace App\Http\Controllers;

use App\Enums\VisitStatus;
use App\Http\Resources\VisitResource;
use App\Models\Department;
use App\Models\Visit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VisitController extends Controller
{
    public function index(Request $request): Response
    {
        $visits = $this->filteredQuery($request)
            ->with(['visitor', 'department'])
            ->latest('checked_in_at')
            ->paginate(20)
            ->withQueryString()
            ->through(fn (Visit $visit) => (new VisitResource($visit))->resolve(request()));

        $user = $request->user();

        return Inertia::render('visits/index', [
            'visits' => $visits,
            'filters' => $request->only(['year', 'status', 'department_id', 'search']),
            'years' => $this->availableYears($request),
            'departments' => $user->isAdmin()
                ? Department::query()->orderBy('name')->get(['id', 'name', 'code'])
                : [],
            'statuses' => array_map(fn (VisitStatus $status) => $status->value, VisitStatus::cases()),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $visits = $this->filteredQuery($request)
            ->with(['visitor', 'department'])
            ->orderBy('checked_in_at')
            ->lazy(500);

        return response()->streamDownload(function () use ($visits): void {
            $output = fopen('php://output', 'w');

            if ($output === false) {
                throw new RuntimeException('Unable to open CSV output stream.');
            }

            fwrite($output, "\xEF\xBB\xBF");
            fputcsv($output, [
                'Tanggal',
                'Nomor Antrean',
                'Nama',
                'Telepon',
                'Instansi',
                'Keperluan',
                'Department',
                'Status',
                'Metode',
                'Check-in',
                'Selesai',
            ]);

            foreach ($visits as $visit) {
                fputcsv($output, [
                    $visit->visit_date->toDateString(),
                    $visit->queue_label,
                    $visit->visitor->name,
                    $visit->visitor->phone,
                    $visit->visitor->origin,
                    $visit->purpose,
                    $visit->department->name,
                    $visit->status->label(),
                    $visit->check_in_method->value,
                    $visit->checked_in_at->toDateTimeString(),
                    $visit->completed_at?->toDateTimeString(),
                ]);
            }

            fclose($output);
        }, 'kunjungan-'.now()->format('Y-m-d').'.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * @return Builder<Visit>
     */
    private function filteredQuery(Request $request): Builder
    {
        $user = $request->user();
        $year = $request->integer('year');

        return Visit::query()
            ->visibleTo($user)
            ->when(
                $user->isAdmin() ? $request->integer('department_id') : null,
                fn (Builder $query, int $departmentId) => $query->where('department_id', $departmentId),
            )
            ->when($year, fn (Builder $query, int $year) => $query->whereYear('visit_date', $year))
            ->when(
                in_array($request->input('status'), array_column(VisitStatus::cases(), 'value'), true),
                fn (Builder $query) => $query->where('status', $request->input('status')),
            )
            ->when($request->input('search'), function (Builder $query, string $search): void {
                $query->whereHas('visitor', fn (Builder $query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('origin', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%"));
            });
    }

    /**
     * @return array<int, int>
     */
    private function availableYears(Request $request): array
    {
        $user = $request->user();
        $earliest = Visit::query()
            ->visibleTo($user)
            ->min('visit_date');

        $firstYear = $earliest ? (int) date('Y', strtotime($earliest)) : now()->year;
        $firstYear = min($firstYear, now()->year);

        return range(now()->year, $firstYear);
    }
}
