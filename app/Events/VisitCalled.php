<?php

namespace App\Events;

use App\Models\Visit;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class VisitCalled implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Visit $visit) {}

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [new Channel('display')];
    }

    /**
     * Hanya data antrean, tanpa data pribadi tamu.
     *
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        $this->visit->loadMissing('department');

        return [
            'id' => $this->visit->id,
            'queue_label' => $this->visit->queue_label,
            'queue_number' => $this->visit->queue_number,
            'call_count' => $this->visit->call_count,
            'department' => [
                'id' => $this->visit->department->id,
                'name' => $this->visit->department->name,
                'code' => $this->visit->department->code,
            ],
        ];
    }
}
