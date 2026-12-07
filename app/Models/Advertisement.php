<?php

namespace App\Models;

use App\Enums\AdvertisementType;
use Database\Factories\AdvertisementFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $title
 * @property AdvertisementType $type
 * @property string $path
 * @property int $duration_seconds
 * @property int $sort_order
 * @property bool $is_active
 */
#[Fillable(['title', 'type', 'path', 'duration_seconds', 'sort_order', 'is_active'])]
class Advertisement extends Model
{
    /** @use HasFactory<AdvertisementFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'type' => AdvertisementType::class,
            'is_active' => 'boolean',
        ];
    }

    /**
     * @param  Builder<Advertisement>  $query
     */
    #[Scope]
    protected function active(Builder $query): void
    {
        $query->where('is_active', true);
    }
}
