<?php

namespace App\Http\Controllers;

use App\Exceptions\UpdateException;
use App\Services\UpdateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class UpdateController extends Controller
{
    public function __construct(private UpdateService $updates) {}

    public function index(): Response
    {
        $release = $this->updates->latestRelease();
        $current = $this->updates->currentVersion();

        return Inertia::render('updates/index', [
            'currentVersion' => $current,
            'release' => $release,
            'state' => match (true) {
                $release['state'] === 'locked' => 'locked',
                $release['state'] === 'error' => 'error',
                $release['tag'] === null => 'no_release',
                $this->updates->isNewer($release['tag'], $current) => 'available',
                default => 'up_to_date',
            },
            'repository' => config('updater.repository'),
            'status' => $this->updates->status(),
        ]);
    }

    public function check(): RedirectResponse
    {
        $release = $this->updates->latestRelease(fresh: true);

        if ($release['state'] === 'ok') {
            $this->toastSuccess('Pemeriksaan update selesai.');
        }

        return back();
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'tag' => ['required', 'string', 'regex:'.UpdateService::SEMVER_PATTERN],
        ], [
            'tag.required' => 'Versi tujuan wajib diisi.',
            'tag.regex' => 'Format versi tidak valid.',
        ]);

        try {
            $this->updates->requestUpdate($data['tag'], $request->user());
        } catch (UpdateException $exception) {
            throw ValidationException::withMessages(['update' => $exception->getMessage()]);
        }

        $this->toastSuccess("Pembaruan ke {$data['tag']} dijadwalkan.");

        return back();
    }

    public function status(): JsonResponse
    {
        return response()->json($this->updates->status());
    }
}
