<?php

namespace App\Http\Controllers;

use App\Enums\VisitStatus;
use App\Http\Resources\VisitResource;
use App\Models\Visit;
use App\Services\VisitService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class QueueController extends Controller
{
    public function index(Request $request): Response
    {
        $visits = $this->scopedQuery($request)
            ->whereDate('visit_date', now()->toDateString())
            ->with(['visitor', 'department'])
            ->orderBy('queue_number')
            ->get();

        return Inertia::render('queue/index', [
            'waiting' => $this->resources($visits->where('status', VisitStatus::Waiting)->values()),
            'serving' => $this->resources($visits->where('status', VisitStatus::Serving)->values()),
            'completed' => $this->resources($visits->where('status', VisitStatus::Completed)->values()),
        ]);
    }

    public function start(Request $request, Visit $visit, VisitService $visits): RedirectResponse
    {
        $this->authorizeVisit($request, $visit);

        try {
            $visits->start($visit, $request->user());
        } catch (ValidationException $exception) {
            return back()->withErrors($exception->errors());
        }

        $this->toastSuccess('Kunjungan mulai dilayani.');

        return back();
    }

    public function recall(Request $request, Visit $visit, VisitService $visits): RedirectResponse
    {
        $this->authorizeVisit($request, $visit);

        try {
            $visits->recall($visit);
        } catch (ValidationException $exception) {
            return back()->withErrors($exception->errors());
        }

        $this->toastSuccess('Nomor dipanggil ulang.');

        return back();
    }

    public function complete(Request $request, Visit $visit, VisitService $visits): RedirectResponse
    {
        $this->authorizeVisit($request, $visit);

        try {
            $visits->complete($visit, $request->user());
        } catch (ValidationException $exception) {
            return back()->withErrors($exception->errors());
        }

        $this->toastSuccess('Kunjungan selesai.');

        return back();
    }

    /**
     * @param  Collection<int, Visit>  $visits
     * @return Collection<int, array<string, mixed>>
     */
    private function resources(Collection $visits): Collection
    {
        return $visits->map(fn (Visit $visit): array => (new VisitResource($visit))->toArray(request()))->values();
    }

    /**
     * @return Builder<Visit>
     */
    private function scopedQuery(Request $request): Builder
    {
        return Visit::query()->visibleTo($request->user());
    }

    private function authorizeVisit(Request $request, Visit $visit): void
    {
        Gate::forUser($request->user())->authorize('serve', $visit);
    }
}
