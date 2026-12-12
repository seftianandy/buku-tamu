<?php

return [

    'face' => [
        'threshold' => (float) env('FACE_MATCH_THRESHOLD', 0.5),
        'samples' => 3,
    ],

    'institution_name' => env('GUESTBOOK_INSTITUTION_NAME', env('APP_NAME', 'Buku Tamu')),

    'ticket' => [
        'return_seconds' => (int) env('GUESTBOOK_TICKET_RETURN_SECONDS', 8),
    ],

    'voice' => [
        'enabled' => (bool) env('GUESTBOOK_VOICE_ENABLED', true),
    ],

    'kiosk' => [
        'key' => env('GUESTBOOK_KIOSK_KEY'),
        'screensaver_seconds' => (int) env('GUESTBOOK_KIOSK_SCREENSAVER_SECONDS', 60),
    ],

    'printer' => [
        'token' => env('GUESTBOOK_PRINTER_TOKEN'),
        'stale_after_seconds' => 60,
        'max_attempts' => 3,
    ],

    'seed_users' => [
        'password' => env('SEED_USER_PASSWORD', 'password'),
    ],

    'seed_admin' => [
        'name' => env('ADMIN_NAME', 'Administrator'),
        'email' => env('ADMIN_EMAIL'),
        'password' => env('ADMIN_PASSWORD'),
    ],

];
