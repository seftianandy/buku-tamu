<?php

namespace App\Models;

use App\Services\FaceRecognitionService;
use Database\Factories\VisitorFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $name
 * @property string $phone
 * @property string $origin
 * @property string|null $address
 * @property string|null $email
 * @property string|null $notes
 * @property string|null $photo_path
 * @property array<int, array<int, float>> $face_descriptors
 * @property Carbon|null $consent_at
 * @property-read Collection<int, Visit> $visits
 */
#[Fillable(['name', 'phone', 'origin', 'address', 'email', 'notes', 'photo_path', 'face_descriptors', 'consent_at'])]
#[Hidden(['face_descriptors'])]
class Visitor extends Model
{
    /** @use HasFactory<VisitorFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::saved(function (Visitor $visitor): void {
            if ($visitor->wasRecentlyCreated || $visitor->wasChanged('face_descriptors')) {
                FaceRecognitionService::forgetIndex();
            }
        });

        static::deleted(fn () => FaceRecognitionService::forgetIndex());
    }

    protected function casts(): array
    {
        return [
            'face_descriptors' => 'encrypted:array',
            'consent_at' => 'datetime',
        ];
    }

    /**
     * @return HasMany<Visit, $this>
     */
    public function visits(): HasMany
    {
        return $this->hasMany(Visit::class);
    }
}
