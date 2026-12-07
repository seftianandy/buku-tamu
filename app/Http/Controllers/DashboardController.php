<?php

namespace App\Http\Controllers;

use App\Enums\VisitStatus;
use App\Models\Department;
use App\Models\Visit;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $today = now()->toDateString();

        $base = Visit::query()->visibleTo($user);

        $stats = [
            'today' => (clone $base)->whereDate('visit_date', $today)->count(),
            'year' => (clone $base)->whereBetween('visit_date', [
                now()->startOfYear()->toDateString(),
                now()->endOfYear()->toDateString(),
            ])->count(),
            'waiting' => (clone $base)->whereDate('visit_date', $today)
                ->where('status', VisitStatus::Waiting->value)->count(),
            'serving' => (clone $base)->whereDate('visit_date', $today)
                ->where('status', VisitStatus::Serving->value)->count(),
            'completed' => (clone $base)->whereDate('visit_date', $today)
                ->where('status', VisitStatus::Completed->value)->count(),
        ];

        $departments = Department::query()
            ->when(! $user->isAdmin(), fn ($query) => $query->whereKey($user->department_id))
            ->withCount([
                'visits as today_count' => fn ($query) => $query->whereDate('visit_date', $today),
                'visits as waiting_count' => fn ($query) => $query
                    ->whereDate('visit_date', $today)
                    ->where('status', VisitStatus::Waiting->value),
                'visits as serving_count' => fn ($query) => $query
                    ->whereDate('visit_date', $today)
                    ->where('status', VisitStatus::Serving->value),
            ])
            ->orderBy('name')
            ->get();

        return Inertia::render('dashboard', [
            'stats' => $stats,
            'departments' => $departments,
        ]);
    }
}
