<?php

namespace App\Http\Controllers;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use App\Http\Resources\VisitResource;
use App\Models\Department;
use App\Models\Visit;
use App\Services\TableExporter;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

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
            'pdfRowLimit' => TableExporter::PDF_ROW_LIMIT,
            'statuses' => array_map(fn (VisitStatus $status) => $status->value, VisitStatus::cases()),
        ]);
    }

    public function export(Request $request, TableExporter $exporter, string $format): SymfonyResponse
    {
        $query = $this->filteredQuery($request)
            ->with(['visitor', 'department'])
            ->orderBy('checked_in_at');

        $headings = [
            'No',
            'Tanggal',
            'Nomor antrean',
            'Nama',
            'Telepon',
            'Instansi',
            'Keperluan',
            'Department',
            'Status',
            'Metode',
            'Check-in',
            'Selesai',
        ];
        $filename = 'riwayat-kunjungan-'.now()->format('Y-m-d');
        $title = 'Riwayat kunjungan';

        if ($format === 'pdf') {
            abort_if(
                (clone $query)->count() > TableExporter::PDF_ROW_LIMIT,
                422,
                'Data terlalu banyak untuk PDF. Persempit filter atau gunakan Excel.',
            );

            return $exporter->pdf($filename, $title, $headings, $this->visitRows($query->get()), $this->filterLabels($request));
        }

        return $exporter->excel(
            $filename,
            $title,
            $headings,
            $this->visitRows($query->lazy(500)),
            [6, 12, 14, 24, 16, 24, 32, 20, 12, 10, 18, 18],
        );
    }

    /**
     * @param  iterable<Visit>  $visits
     * @return \Generator<int, list<int|string|null>>
     */
    private function visitRows(iterable $visits): \Generator
    {
        $number = 0;

        foreach ($visits as $visit) {
            yield [
                ++$number,
                $visit->visit_date->format('d/m/Y'),
                $visit->queue_label,
                $visit->visitor->name,
                $visit->visitor->phone,
                $visit->visitor->origin,
                $visit->purpose,
                $visit->department->name,
                $visit->status->label(),
                $visit->check_in_method === CheckInMethod::Face ? 'Wajah' : 'Manual',
                $visit->checked_in_at->format('d/m/Y H:i'),
                $visit->completed_at?->format('d/m/Y H:i'),
            ];
        }
    }

    /**
     * @return list<string>
     */
    private function filterLabels(Request $request): array
    {
        $labels = [];

        if ($request->integer('year')) {
            $labels[] = 'Tahun '.$request->integer('year');
        }

        $status = VisitStatus::tryFrom((string) $request->input('status'));

        if ($status) {
            $labels[] = 'Status '.$status->label();
        }

        if ($request->user()->isAdmin() && $request->integer('department_id')) {
            $department = Department::query()->find($request->integer('department_id'));

            if ($department) {
                $labels[] = 'Department '.$department->name;
            }
        }

        if ($request->filled('search')) {
            $labels[] = 'Pencarian "'.$request->string('search').'"';
        }

        return $labels;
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
