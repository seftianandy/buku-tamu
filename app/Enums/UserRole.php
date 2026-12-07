<?php

namespace App\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Staff = 'staff';

    public function isAdmin(): bool
    {
        return $this === self::Admin;
    }
}
