<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sinyal perubahan antrean tanpa data pribadi untuk panel admin/staf.
 */
class QueueChanged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    /**
     * @param  list<int>  $departmentIds
     */
    public function __construct(public array $departmentIds = []) {}

    /**
     * @return array<int, Channel|PrivateChannel>
     */
    public function broadcastOn(): array
    {
        $channels = [new PrivateChannel('admin.visits')];

        foreach (array_values(array_unique($this->departmentIds)) as $departmentId) {
            $channels[] = new PrivateChannel('department.'.$departmentId);
        }

        return $channels;
    }
}
