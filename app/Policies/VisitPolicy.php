<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Visit;

class VisitPolicy
{
    /**
     * Admin dapat melayani semua pos; staf hanya pos departemennya.
     */
    public function serve(User $user, Visit $visit): bool
    {
        return $user->isAdmin() || $visit->department_id === $user->department_id;
    }
}
