<?php

namespace App\Models;

use App\Enums\CheckInMethod;
use App\Enums\VisitStatus;
use Database\Factories\VisitFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo as BelongsToRelation;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property int $visitor_id
 * @property int $department_id
 * @property string $purpose
 * @property Carbon $visit_date
 * @property int $queue_number
 * @property string $queue_label
 * @property VisitStatus $status
 * @property int $call_count
 * @property Carbon|null $last_called_at
 * @property CheckInMethod $check_in_method
 * @property Carbon $checked_in_at
 * @property Carbon|null $serving_started_at
 * @property Carbon|null $completed_at
 * @property string $public_token
 * @property-read Visitor $visitor
 * @property-read Department $department
 * @property int|null $completed_by
 * @property-read User|null $servedBy
 * @property-read User|null $completedBy
 * @property-read User|null $createdBy
 */
#[Fillable([
    'visitor_id',
    'department_id',
    'purpose',
    'visit_date',
    'queue_number',
    'queue_label',
    'status',
    'call_count',
    'last_called_at',
    'check_in_method',
    'checked_in_at',
    'serving_started_at',
    'completed_at',
    'served_by',
    'completed_by',
    'created_by',
    'public_token',
])]
class Visit extends Model
{
    /** @use HasFactory<VisitFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::creating(function (Visit $visit) {
            $visit->public_token ??= (string) Str::uuid();
            $visit->queue_label ??= sprintf(
                '%s-%03d',
                Department::find($visit->department_id)->code ?? 'QUE',
                $visit->queue_number,
            );
        });
    }

    protected function casts(): array
    {
        return [
            'visit_date' => 'date',
            'status' => VisitStatus::class,
            'check_in_method' => CheckInMethod::class,
            'checked_in_at' => 'datetime',
            'serving_started_at' => 'datetime',
            'completed_at' => 'datetime',
            'last_called_at' => 'datetime',
        ];
    }

    /**
     * @return HasMany<PrintJob, $this>
     */
    public function printJobs(): HasMany
    {
        return $this->hasMany(PrintJob::class);
    }

    /**
     * @return BelongsToRelation<Visitor, $this>
     */
    public function visitor(): BelongsToRelation
    {
        return $this->belongsTo(Visitor::class);
    }

    /**
     * @return BelongsToRelation<Department, $this>
     */
    public function department(): BelongsToRelation
    {
        return $this->belongsTo(Department::class);
    }

    /**
     * @return BelongsToRelation<User, $this>
     */
    public function servedBy(): BelongsToRelation
    {
        return $this->belongsTo(User::class, 'served_by');
    }

    /**
     * @return BelongsToRelation<User, $this>
     */
    public function completedBy(): BelongsToRelation
    {
        return $this->belongsTo(User::class, 'completed_by');
    }

    /**
     * Batasi kunjungan sesuai hak akses: admin melihat semua, staf hanya departemennya.
     *
     * @param  Builder<Visit>  $query
     */
    #[Scope]
    protected function visibleTo(Builder $query, User $user): void
    {
        if (! $user->isAdmin()) {
            $query->where('department_id', $user->department_id);
        }
    }

    /**
     * @return BelongsToRelation<User, $this>
     */
    public function createdBy(): BelongsToRelation
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
