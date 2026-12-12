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
     * Public payload for the waiting-room display and the kiosk screensaver.
     *
     * @return array{id: int, title: string, type: string, url: string, duration_seconds: int}
     */
    public function toDisplayArray(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'type' => $this->type->value,
            'url' => route('display.ads.file', $this, absolute: false),
            'duration_seconds' => $this->duration_seconds,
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
