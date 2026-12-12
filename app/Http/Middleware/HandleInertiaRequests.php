<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;
use Symfony\Component\HttpFoundation\Response;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Routes rendered by the standalone Vue kiosk app instead of the React app.
     *
     * @var list<string>
     */
    private const KIOSK_ROUTES = ['kiosk', 'kiosk.status'];

    /**
     * Inertia visits coming from the React app cannot render the Vue kiosk
     * pages, so they are turned into a full page load of the kiosk root view.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->inertia() && $request->isMethod('GET') && $this->isKioskRequest($request)) {
            return Inertia::location($request->fullUrl());
        }

        return parent::handle($request, $next);
    }

    /**
     * Determine the root template that is loaded on the first page visit.
     */
    public function rootView(Request $request): string
    {
        return $this->isKioskRequest($request) ? 'kiosk' : $this->rootView;
    }

    private function isKioskRequest(Request $request): bool
    {
        return $request->routeIs(self::KIOSK_ROUTES);
    }

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => fn () => $request->user()?->loadMissing('department'),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
