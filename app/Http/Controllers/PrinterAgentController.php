<?php

namespace App\Http\Controllers;

use App\Models\PrintJob;
use App\Services\SettingsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use ZipArchive;

class PrinterAgentController extends Controller
{
    public function index(Request $request, SettingsService $settings): Response
    {
        $lastSeen = Cache::get(PrinterJobController::LAST_SEEN_CACHE_KEY);

        return Inertia::render('printer-agent/index', [
            'tokenConfigured' => $settings->printerToken() !== '',
            'serverUrl' => $request->getSchemeAndHttpHost(),
            'lastSeenAt' => $lastSeen,
            'agentOnline' => $lastSeen !== null && now()->diffInSeconds($lastSeen, true) <= 30,
            'pendingJobs' => PrintJob::query()->whereIn('status', ['pending', 'printing'])->count(),
        ]);
    }

    public function download(Request $request, SettingsService $settings): BinaryFileResponse
    {
        abort_if($settings->printerToken() === '', 422, 'Token printer belum dibuat. Buat di halaman Konfigurasi.');

        $source = base_path('printer-agent');
        abort_unless(is_dir($source), 404);

        $archivePath = tempnam(sys_get_temp_dir(), 'printer-agent-');
        $zip = new ZipArchive;
        $zip->open($archivePath, ZipArchive::CREATE | ZipArchive::OVERWRITE);

        foreach (File::allFiles($source) as $file) {
            $relative = $file->getRelativePathname();

            if (str_starts_with($relative, 'node_modules') || $relative === 'config.json') {
                continue;
            }

            $zip->addFile($file->getPathname(), 'printer-agent/'.$relative);
        }

        $zip->addFromString('printer-agent/config.json', json_encode([
            'serverUrl' => $request->getSchemeAndHttpHost(),
            'token' => $settings->printerToken(),
            'pollIntervalMs' => 2000,
            'printer' => [
                'type' => 'console',
                'host' => '192.168.1.100',
                'port' => 9100,
                'name' => 'NAMA_PRINTER',
                'paperWidth' => 32,
            ],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");
        $zip->close();

        return response()->download($archivePath, 'printer-agent.zip')->deleteFileAfterSend();
    }
}
