<?php

namespace App\Enums;

enum VisitStatus: string
{
    case Waiting = 'waiting';
    case Serving = 'serving';
    case Completed = 'completed';
    case Expired = 'expired';

    public function label(): string
    {
        return match ($this) {
            self::Waiting => 'Menunggu',
            self::Serving => 'Dilayani',
            self::Completed => 'Selesai',
            self::Expired => 'Kedaluwarsa',
        };
    }
}
