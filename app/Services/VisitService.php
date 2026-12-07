<?php

namespace App\Services;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use App\Events\QueueUpdated;
use App\Events\VisitCalled;
use App\Events\VisitCheckedIn;
use App\Events\VisitStatusChanged;
use App\Models\Department;
use App\Models\User;
use App\Models\Visit;
use App\Models\Visitor;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VisitService
{
    private const MAX_QUEUE_ATTEMPTS = 3;

    public function checkIn(
        Visitor $visitor,
        Department $department,
        string $purpose,
        CheckInMethod $method,
        ?User $actor = null,
    ): Visit {
        $attempt = 0;

        while (true) {
            try {
                $visit = $this->createVisit($visitor, $department, $purpose, $method, $actor);

                break;
            } catch (UniqueConstraintViolationException $exception) {
                if (++$attempt >= self::MAX_QUEUE_ATTEMPTS) {
                    throw $exception;
                }
            }
        }

        VisitCheckedIn::dispatch($visit);
        QueueUpdated::dispatch();

        return $visit;
    }

    private function createVisit(
        Visitor $visitor,
        Department $department,
        string $purpose,
        CheckInMethod $method,
        ?User $actor,
    ): Visit {
        return DB::transaction(function () use ($visitor, $department, $purpose, $method, $actor): Visit {
            $department = Department::query()->lockForUpdate()->findOrFail($department->id);
            Visitor::query()->lockForUpdate()->findOrFail($visitor->id);

            $hasActiveVisit = Visit::query()
                ->where('visitor_id', $visitor->id)
                ->whereDate('visit_date', now()->toDateString())
                ->whereIn('status', [VisitStatus::Waiting, VisitStatus::Serving])
                ->exists();

            if ($hasActiveVisit) {
                throw ValidationException::withMessages([
                    'visitor' => 'Tamu masih memiliki kunjungan aktif.',
                ]);
            }

            $visitDate = now()->toDateString();
            $queueNumber = (int) Visit::query()
                ->where('department_id', $department->id)
                ->whereDate('visit_date', $visitDate)
                ->max('queue_number') + 1;

            return Visit::create([
                'visitor_id' => $visitor->id,
                'department_id' => $department->id,
                'purpose' => $purpose,
                'visit_date' => $visitDate,
                'queue_number' => $queueNumber,
                'status' => VisitStatus::Waiting,
                'check_in_method' => $method,
                'checked_in_at' => now(),
                'created_by' => $method === CheckInMethod::Manual ? $actor?->id : null,
            ])->load(['visitor', 'department']);
        });
    }

    public function start(Visit $visit, User $actor): Visit
    {
        $visit = DB::transaction(function () use ($visit, $actor): Visit {
            $visit = Visit::query()->lockForUpdate()->findOrFail($visit->id);
            Department::query()->lockForUpdate()->findOrFail($visit->department_id);

            if ($visit->status !== VisitStatus::Waiting) {
                throw ValidationException::withMessages([
                    'visit' => 'Kunjungan ini tidak sedang menunggu.',
                ]);
            }

            $departmentIsBusy = Visit::query()
                ->where('department_id', $visit->department_id)
                ->where('status', VisitStatus::Serving)
                ->exists();

            if ($departmentIsBusy) {
                throw ValidationException::withMessages([
                    'visit' => 'Department masih melayani tamu lain.',
                ]);
            }

            $visit->forceFill([
                'status' => VisitStatus::Serving,
                'serving_started_at' => now(),
                'served_by' => $actor->id,
                'call_count' => 1,
                'last_called_at' => now(),
            ])->save();

            return $visit->load(['visitor', 'department']);
        });

        VisitStatusChanged::dispatch($visit);
        VisitCalled::dispatch($visit);
        QueueUpdated::dispatch();

        return $visit;
    }

    public function recall(Visit $visit): Visit
    {
        $visit = DB::transaction(function () use ($visit): Visit {
            $visit = Visit::query()->lockForUpdate()->findOrFail($visit->id);

            if ($visit->status !== VisitStatus::Serving) {
                throw ValidationException::withMessages([
                    'visit' => 'Hanya kunjungan yang sedang dilayani yang dapat dipanggil ulang.',
                ]);
            }

            $visit->forceFill([
                'call_count' => $visit->call_count + 1,
                'last_called_at' => now(),
            ])->save();

            return $visit->load(['visitor', 'department']);
        });

        VisitCalled::dispatch($visit);

        return $visit;
    }

    public function complete(Visit $visit, User $actor): Visit
    {
        $visit = DB::transaction(function () use ($visit, $actor): Visit {
            $visit = Visit::query()->lockForUpdate()->findOrFail($visit->id);

            if ($visit->status !== VisitStatus::Serving) {
                throw ValidationException::withMessages([
                    'visit' => 'Kunjungan ini tidak sedang dilayani.',
                ]);
            }

            $visit->forceFill([
                'status' => VisitStatus::Completed,
                'completed_at' => now(),
                'completed_by' => $actor->id,
            ])->save();

            return $visit->load(['visitor', 'department']);
        });

        VisitStatusChanged::dispatch($visit);
        QueueUpdated::dispatch();

        return $visit;
    }
}
