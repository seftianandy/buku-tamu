<?php

namespace App\Http\Controllers;

use App\Enums\VisitStatus;
use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /** Reporting windows offered on the dashboard charts. */
    private const PERIODS = ['today', 'week', 'month', 'year'];

    private const TOP_VISITOR_LIMIT = 10;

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

        $period = in_array($request->query('period'), self::PERIODS, true)
            ? (string) $request->query('period')
            : 'month';

        return Inertia::render('dashboard', [
            'stats' => $stats,
            'departments' => $departments,
            'period' => $period,
            'visitChart' => fn (): array => $this->visitChart($user, $period),
            'topVisitors' => fn (): array => $this->topVisitors($user, $period),
        ]);
    }

    /**
     * Start and end of the reporting window, both inclusive.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    private function range(string $period): array
    {
        $now = CarbonImmutable::now();

        return match ($period) {
            'today' => [$now->startOfDay(), $now->endOfDay()],
            'week' => [$now->startOfWeek(CarbonInterface::MONDAY), $now->endOfWeek(CarbonInterface::SUNDAY)],
            'year' => [$now->startOfYear(), $now->endOfYear()],
            default => [$now->startOfMonth(), $now->endOfMonth()],
        };
    }

    /**
     * Visit counts per hour (today), day (week, month) or month (year).
     *
     * @return array{total: int, points: list<array{label: string, total: int}>}
     */
    private function visitChart(User $user, string $period): array
    {
        [$start, $end] = $this->range($period);
        $visits = Visit::query()
            ->visibleTo($user)
            ->whereDate('visit_date', '>=', $start->toDateString())
            ->whereDate('visit_date', '<=', $end->toDateString());

        if ($period === 'today') {
            $hours = array_fill(0, 24, 0);

            foreach ($visits->pluck('checked_in_at') as $checkedInAt) {
                $hours[CarbonImmutable::parse($checkedInAt)->hour]++;
            }

            $points = array_map(
                fn (int $hour, int $total): array => ['label' => sprintf('%02d:00', $hour), 'total' => $total],
                array_keys($hours),
                $hours,
            );
        } else {
            /** @var array<string, int> $perDay */
            $perDay = $visits
                ->selectRaw('visit_date, count(*) as total')
                ->groupBy('visit_date')
                ->get()
                ->mapWithKeys(fn (Visit $visit): array => [
                    CarbonImmutable::parse($visit->getRawOriginal('visit_date'))->toDateString() => (int) $visit->getAttribute('total'),
                ])
                ->all();

            $points = $period === 'year'
                ? $this->monthlyPoints($start, $perDay)
                : $this->dailyPoints($start, $end, $perDay, $period === 'week');
        }

        return [
            'total' => array_sum(array_column($points, 'total')),
            'points' => $points,
        ];
    }

    /**
     * @param  array<string, int>  $perDay
     * @return list<array{label: string, total: int}>
     */
    private function dailyPoints(CarbonImmutable $start, CarbonImmutable $end, array $perDay, bool $weekdayLabels): array
    {
        $points = [];

        for ($day = $start; $day->lte($end); $day = $day->addDay()) {
            $points[] = [
                'label' => $weekdayLabels ? $day->translatedFormat('D d/m') : $day->format('j'),
                'total' => $perDay[$day->toDateString()] ?? 0,
            ];
        }

        return $points;
    }

    /**
     * @param  array<string, int>  $perDay
     * @return list<array{label: string, total: int}>
     */
    private function monthlyPoints(CarbonImmutable $start, array $perDay): array
    {
        $months = array_fill(1, 12, 0);

        foreach ($perDay as $date => $total) {
            $months[(int) substr($date, 5, 2)] += $total;
        }

        $points = [];

        foreach ($months as $month => $total) {
            $points[] = [
                'label' => $start->setMonth($month)->translatedFormat('M'),
                'total' => $total,
            ];
        }

        return $points;
    }

    /**
     * Visitors with the most visits in the period.
     *
     * @return list<array{id: int, name: string, origin: string, total: int}>
     */
    private function topVisitors(User $user, string $period): array
    {
        [$start, $end] = $this->range($period);

        $totals = Visit::query()
            ->visibleTo($user)
            ->whereDate('visit_date', '>=', $start->toDateString())
            ->whereDate('visit_date', '<=', $end->toDateString())
            ->selectRaw('visitor_id, count(*) as total')
            ->groupBy('visitor_id')
            ->orderByDesc('total')
            ->orderBy('visitor_id')
            ->limit(self::TOP_VISITOR_LIMIT)
            ->pluck('total', 'visitor_id');

        $visitors = Visitor::query()
            ->whereKey($totals->keys())
            ->get(['id', 'name', 'origin'])
            ->keyBy('id');

        $ranked = $totals
            ->map(fn (int|string $total, int|string $visitorId): ?array => ($visitor = $visitors->get($visitorId)) ? [
                'id' => $visitor->id,
                'name' => $visitor->name,
                'origin' => $visitor->origin,
                'total' => (int) $total,
            ] : null)
            ->filter()
            ->all();

        return array_values($ranked);
    }
}
