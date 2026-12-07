<?php

namespace App\Http\Middleware;

use App\Services\SettingsService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureKioskDevice
{
    public function __construct(private SettingsService $settings) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->settings->isKioskPaired($request)) {
            return response()->json(['message' => 'Perangkat kiosk belum dipasangkan.'], 403);
        }

        return $next($request);
    }
}
