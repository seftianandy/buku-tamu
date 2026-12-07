<?php

namespace App\Http\Controllers;

use App\Enums\CheckInMethod;
use App\Http\Requests\ManualCheckInRequest;
use App\Http\Requests\VisitorUpdateRequest;
use App\Http\Resources\VisitResource;
use App\Models\Department;
use App\Models\Visit;
use App\Models\Visitor;
use App\Services\VisitService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class VisitorController extends Controller
{
    public function index(Request $request): Response
    {
        $visitors = Visitor::query()
            ->when($request->input('search'), function ($query, string $search): void {
                $query->where(fn ($query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('origin', 'like', "%{$search}%"));
            })
            ->withCount([
                'visits as visits_this_year_count' => fn ($query) => $query->whereBetween('visit_date', [
                    now()->startOfYear()->toDateString(),
                    now()->endOfYear()->toDateString(),
                ]),
            ])
            ->withMax('visits as latest_visit_at', 'checked_in_at')
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('visitors/index', [
            'visitors' => $visitors,
            'filters' => $request->only(['search']),
        ]);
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
        $this->deletePhoto($visitor);

        $visitor->delete();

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
