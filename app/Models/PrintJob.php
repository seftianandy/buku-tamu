<?php

namespace App\Models;

use App\Enums\PrintJobStatus;
use Database\Factories\PrintJobFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $visit_id
 * @property PrintJobStatus $status
 * @property int $attempts
 * @property Carbon|null $claimed_at
 * @property Carbon|null $printed_at
 * @property string|null $error
 * @property-read Visit $visit
 */
#[Fillable(['visit_id', 'status', 'attempts', 'claimed_at', 'printed_at', 'error'])]
class PrintJob extends Model
{
    /** @use HasFactory<PrintJobFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'status' => PrintJobStatus::class,
            'claimed_at' => 'datetime',
            'printed_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Visit, $this>
     */
    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }
}
