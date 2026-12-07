<?php

namespace App\Http\Resources;

use App\Models\Visit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Visit
 */
class VisitResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'queue_number' => $this->queue_number,
            'queue_label' => $this->queue_label,
            'purpose' => $this->purpose,
            'visit_date' => $this->visit_date->toDateString(),
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'call_count' => $this->call_count,
            'check_in_method' => $this->check_in_method->value,
            'checked_in_at' => $this->checked_in_at->toIso8601String(),
            'serving_started_at' => $this->serving_started_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'visitor' => $this->whenLoaded('visitor', fn () => [
                'id' => $this->visitor->id,
                'name' => $this->visitor->name,
                'origin' => $this->visitor->origin,
            ]),
            'department' => $this->whenLoaded('department', fn () => [
                'id' => $this->department->id,
                'name' => $this->department->name,
                'code' => $this->department->code,
            ]),
        ];
    }
}
