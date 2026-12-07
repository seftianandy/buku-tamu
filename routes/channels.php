<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('department.{departmentId}', function (User $user, int $departmentId) {
    return $user->isAdmin() || $user->department_id === $departmentId;
});

Broadcast::channel('admin.visits', function (User $user) {
    return $user->isAdmin();
});
