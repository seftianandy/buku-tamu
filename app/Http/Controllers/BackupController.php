<?php

namespace App\Http\Controllers;

use App\Exceptions\BackupException;
use App\Http\Requests\RestoreBackupRequest;
use App\Http\Requests\UploadBackupRequest;
use App\Services\BackupService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class BackupController extends Controller
{
    public function __construct(private BackupService $backups) {}

    public function index(): Response
    {
        return Inertia::render('backups/index', [
            'backups' => $this->backups->all(),
            'confirmationPhrase' => RestoreBackupRequest::CONFIRMATION_PHRASE,
        ]);
    }

    public function store(): RedirectResponse
    {
        $this->runOrFail(fn () => $this->backups->create());

        $this->toastSuccess('Backup berhasil dibuat.');

        return back();
    }

    public function upload(UploadBackupRequest $request): RedirectResponse
    {
        $this->runOrFail(fn () => $this->backups->import($request->file('backup')->getRealPath()), 'backup');

        $this->toastSuccess('File backup diunggah. Pilih Pulihkan untuk memakainya.');

        return back();
    }

    public function download(string $backup): BinaryFileResponse
    {
        abort_unless($this->backups->exists($backup), 404);

        return response()->download($this->backups->path($backup), $backup);
    }

    public function destroy(string $backup): RedirectResponse
    {
        abort_unless($this->backups->exists($backup), 404);

        $this->backups->delete($backup);

        $this->toastSuccess('Backup dihapus.');

        return back();
    }

    public function restore(RestoreBackupRequest $request, string $backup): RedirectResponse
    {
        abort_unless($this->backups->exists($backup), 404);

        $this->runOrFail(fn () => $this->backups->restore($backup));

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')
            ->with('status', 'Data berhasil dipulihkan. Silakan login ulang.');
    }

    /**
     * Turn backup failures into a validation error the page can show.
     *
     * @template TResult
     *
     * @param  callable(): TResult  $callback
     * @return TResult
     */
    private function runOrFail(callable $callback, string $field = 'backup_action'): mixed
    {
        try {
            return $callback();
        } catch (BackupException $exception) {
            throw ValidationException::withMessages([$field => $exception->getMessage()]);
        }
    }
}
