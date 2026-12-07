<?php

namespace App\Events;

use App\Models\Visit;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class VisitStatusChanged implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Visit $visit) {}

    /**
     * @return array<int, PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('department.'.$this->visit->department_id),
            new PrivateChannel('admin.visits'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        $this->visit->loadMissing(['visitor', 'department']);

        return [
            'id' => $this->visit->id,
            'queue_label' => $this->visit->queue_label,
            'status' => $this->visit->status->value,
            'status_label' => $this->visit->status->label(),
            'visitor' => [
                'name' => $this->visit->visitor->name,
                'origin' => $this->visit->visitor->origin,
            ],
            'department' => [
                'id' => $this->visit->department->id,
                'name' => $this->visit->department->name,
                'code' => $this->visit->department->code,
            ],
        ];
    }
}
