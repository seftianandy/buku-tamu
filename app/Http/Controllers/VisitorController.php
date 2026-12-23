<?php

namespace App\Http\Controllers;

use App\Enums\CheckInMethod;
use App\Events\QueueChanged;
use App\Events\QueueUpdated;
use App\Http\Requests\ManualCheckInRequest;
use App\Http\Requests\VisitorUpdateRequest;
use App\Http\Resources\VisitResource;
use App\Models\Department;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\TableExporter;
use App\Services\VisitService;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VisitorController extends Controller
{
    public function index(Request $request): Response
    {
        $visitors = $this->filteredQuery($request)
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('visitors/index', [
            'visitors' => $visitors,
            'pdfRowLimit' => TableExporter::PDF_ROW_LIMIT,
            'filters' => $request->only(['search']),
        ]);
    }

    public function export(Request $request, TableExporter $exporter, string $format): SymfonyResponse
    {
        $query = $this->filteredQuery($request)->orderBy('name');
        $headings = [
            'No',
            'Nama',
            'Telepon',
            'Email',
            'Instansi / asal',
            'Alamat',
            'Kunjungan '.now()->year,
            'Terakhir datang',
            'Terdaftar',
        ];
        $filename = 'data-tamu-'.now()->format('Y-m-d');
        $title = 'Data tamu';

        if ($format === 'pdf') {
            abort_if(
                (clone $query)->count() > TableExporter::PDF_ROW_LIMIT,
                422,
                'Data terlalu banyak untuk PDF. Persempit pencarian atau gunakan Excel.',
            );

            $filters = $request->filled('search') ? ['Pencarian "'.$request->string('search').'"'] : [];

            return $exporter->pdf($filename, $title, $headings, $this->visitorRows($query->get()), $filters);
        }

        return $exporter->excel(
            $filename,
            $title,
            $headings,
            $this->visitorRows($query->lazy(500)),
            [6, 26, 16, 26, 26, 32, 14, 16, 14],
        );
    }

    /**
     * @param  iterable<Visitor>  $visitors
     * @return Generator<int, list<int|string|null>>
     */
    private function visitorRows(iterable $visitors): Generator
    {
        $number = 0;

        foreach ($visitors as $visitor) {
            $latestVisit = $visitor->getAttribute('latest_visit_at');

            yield [
                ++$number,
                $visitor->name,
                $visitor->phone,
                $visitor->email,
                $visitor->origin,
                $visitor->address,
                (int) $visitor->getAttribute('visits_this_year_count'),
                $latestVisit ? Carbon::parse($latestVisit)->format('d/m/Y H:i') : 'Belum pernah',
                $visitor->created_at?->format('d/m/Y'),
            ];
        }
    }

    /**
     * @return Builder<Visitor>
     */
    private function filteredQuery(Request $request): Builder
    {
        return Visitor::query()
            ->when($request->input('search'), function (Builder $query, string $search): void {
                $query->where(fn (Builder $query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('origin', 'like', "%{$search}%"));
            })
            ->withCount([
                'visits as visits_this_year_count' => fn (Builder $query) => $query->whereBetween('visit_date', [
                    now()->startOfYear()->toDateString(),
                    now()->endOfYear()->toDateString(),
                ]),
            ])
            ->withMax('visits as latest_visit_at', 'checked_in_at');
    }

    public function show(Visitor $visitor): Response
    {
        $visitor->load(['visits' => fn ($query) => $query->with('department')->latest('checked_in_at')]);
        $visitor->loadCount([
            'visits as visits_this_year_count' => fn ($query) => $query->whereBetween('visit_date', [
                now()->startOfYear()->toDateString(),
                now()->endOfYear()->toDateString(),
            ]),
        ]);

        return Inertia::render('visitors/show', [
            'visitor' => $visitor,
            'has_face' => $visitor->face_descriptors !== [],
            'visits' => $visitor->visits
                ->map(fn (Visit $visit) => (new VisitResource($visit))->resolve(request()))
                ->values(),
            'yearly_counts' => $visitor->visits
                ->groupBy(fn (Visit $visit) => $visit->visit_date->year)
                ->map->count()
                ->sortKeysDesc(),
            'departments' => Department::query()->active()->orderBy('name')->get(['id', 'name', 'code']),
        ]);
    }

    public function update(VisitorUpdateRequest $request, Visitor $visitor): RedirectResponse
    {
        $visitor->update($request->validated());

        $this->toastSuccess('Data tamu diperbarui.');

        return back();
    }

    public function destroy(Visitor $visitor): RedirectResponse
    {
        $departmentIds = $visitor->visits()
            ->pluck('department_id')
            ->map(fn (int|string $id): int => (int) $id)
            ->all();

        $this->deletePhoto($visitor);

        $visitor->delete();

        QueueUpdated::dispatch();
        QueueChanged::dispatch($departmentIds);

        $this->toastSuccess('Tamu dan seluruh riwayat kunjungannya dihapus.');

        return to_route('visitors.index');
    }

    public function resetFace(Visitor $visitor): RedirectResponse
    {
        $this->deletePhoto($visitor);

        $visitor->forceFill([
            'photo_path' => null,
            'face_descriptors' => [],
            'consent_at' => null,
        ])->save();

        $this->toastSuccess('Data wajah direset. Riwayat kunjungan tetap tersimpan.');

        return back();
    }

    public function photo(Visitor $visitor): StreamedResponse
    {
        abort_unless($visitor->photo_path && Storage::disk('local')->exists($visitor->photo_path), 404);

        return Storage::disk('local')->response($visitor->photo_path);
    }

    public function checkIn(ManualCheckInRequest $request, Visitor $visitor, VisitService $visits): RedirectResponse
    {
        try {
            $visits->checkIn(
                $visitor,
                Department::query()->findOrFail((int) $request->validated('department_id')),
                $request->validated('purpose'),
                CheckInMethod::Manual,
                $request->user(),
            );
        } catch (ValidationException $exception) {
            return back()->withErrors($exception->errors());
        }

        $this->toastSuccess('Tamu berhasil check-in.');

        return back();
    }

    private function deletePhoto(Visitor $visitor): void
    {
        if ($visitor->photo_path) {
            Storage::disk('local')->delete($visitor->photo_path);
        }
    }
}
