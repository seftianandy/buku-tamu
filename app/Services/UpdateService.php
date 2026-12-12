<?php

namespace App\Services;

use App\Exceptions\UpdateException;
use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;

/**
 * Checks GitHub for newer release tags and hands install requests to the host
 * updater (docker/update.sh) through files in the shared state directory.
 */
class UpdateService
{
    public const CACHE_KEY = 'updater.latest-release';

    public const SEMVER_PATTERN = '/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/';

    public const LOCKED_MESSAGE = 'Update aplikasi terkunci oleh developer.';

    private const LOG_LINES = 200;

    /**
     * Latest release on GitHub.
     *
     * @return array{state: 'ok'|'locked'|'error', tag: string|null, url: string|null, message: string|null, checked_at: string}
     */
    public function latestRelease(bool $fresh = false): array
    {
        if ($fresh) {
            Cache::forget(self::CACHE_KEY);
        }

        return Cache::remember(
            self::CACHE_KEY,
            now()->addMinutes(max(1, (int) config('updater.cache_minutes'))),
            fn (): array => $this->fetchLatestRelease(),
        );
    }

    public function currentVersion(): string
    {
        $file = (string) config('updater.version_file');

        if (File::exists($file)) {
            $version = trim(File::get($file));

            if ($version !== '') {
                return $version;
            }
        }

        if (File::isDirectory(base_path('.git'))) {
            $result = Process::path(base_path())->run(['git', 'describe', '--tags', '--abbrev=0']);

            if ($result->successful() && trim($result->output()) !== '') {
                return trim($result->output());
            }
        }

        return 'dev';
    }

    public function isNewer(string $tag, string $current): bool
    {
        if (preg_match(self::SEMVER_PATTERN, $current) !== 1) {
            return true;
        }

        return version_compare($this->normalize($tag), $this->normalize($current), '>');
    }

    /**
     * Queues an install of the latest release for the host updater.
     */
    public function requestUpdate(string $tag, User $user): void
    {
        $release = $this->latestRelease(fresh: true);

        if ($release['state'] === 'locked') {
            throw new UpdateException(self::LOCKED_MESSAGE);
        }

        if ($release['state'] === 'error' || $release['tag'] === null) {
            throw new UpdateException($release['message'] ?? 'Rilis terbaru tidak dapat diperiksa.');
        }

        if ($tag !== $release['tag']) {
            throw new UpdateException('Versi yang diminta bukan rilis terbaru. Muat ulang halaman lalu coba lagi.');
        }

        if (! $this->isNewer($tag, $this->currentVersion())) {
            throw new UpdateException('Aplikasi sudah memakai versi terbaru.');
        }

        if (in_array($this->status()['state'], ['queued', 'running'], true)) {
            throw new UpdateException('Pembaruan lain sedang berjalan.');
        }

        $now = now()->toIso8601String();

        $this->writeJson('request.json', [
            'id' => (string) Str::uuid(),
            'tag' => $tag,
            'requested_by' => $user->email,
            'requested_at' => $now,
        ]);
        $this->writeJson('status.json', [
            'state' => 'queued',
            'step' => 'Menunggu updater host',
            'tag' => $tag,
            'started_at' => null,
            'finished_at' => null,
            'message' => null,
            'updated_at' => $now,
        ]);
    }

    /**
     * Progress reported by the host updater.
     *
     * @return array{state: string, step: string|null, tag: string|null, message: string|null, started_at: string|null, finished_at: string|null, updated_at: string|null, updater_online: bool, heartbeat_at: string|null, log: string}
     */
    public function status(): array
    {
        $status = $this->readJson('status.json');
        $heartbeat = $this->path('heartbeat');
        $heartbeatAt = File::exists($heartbeat) ? File::lastModified($heartbeat) : null;

        return [
            'state' => $this->stringOrNull($status['state'] ?? null) ?? 'idle',
            'step' => $this->stringOrNull($status['step'] ?? null),
            'tag' => $this->stringOrNull($status['tag'] ?? null),
            'message' => $this->stringOrNull($status['message'] ?? null),
            'started_at' => $this->stringOrNull($status['started_at'] ?? null),
            'finished_at' => $this->stringOrNull($status['finished_at'] ?? null),
            'updated_at' => $this->stringOrNull($status['updated_at'] ?? null),
            'updater_online' => $heartbeatAt !== null
                && now()->getTimestamp() - $heartbeatAt <= (int) config('updater.heartbeat_seconds'),
            'heartbeat_at' => $heartbeatAt !== null ? date(DATE_ATOM, $heartbeatAt) : null,
            'log' => $this->logTail(),
        ];
    }

    /**
     * @return array{state: 'ok'|'locked'|'error', tag: string|null, url: string|null, message: string|null, checked_at: string}
     */
    private function fetchLatestRelease(): array
    {
        $repository = (string) config('updater.repository');
        $result = [
            'state' => 'error',
            'tag' => null,
            'url' => null,
            'message' => null,
            'checked_at' => now()->toIso8601String(),
        ];

        try {
            $response = Http::withHeaders([
                'Accept' => 'application/vnd.github+json',
                'User-Agent' => 'buku-tamu-updater',
            ])
                ->timeout(10)
                ->get("https://api.github.com/repos/{$repository}/tags", ['per_page' => 100]);
        } catch (ConnectionException) {
            return [...$result, 'message' => 'GitHub tidak dapat dihubungi. Periksa koneksi internet server.'];
        }

        if (in_array($response->status(), [401, 404], true)) {
            return [...$result, 'state' => 'locked', 'message' => self::LOCKED_MESSAGE];
        }

        if (in_array($response->status(), [403, 429], true)) {
            return [...$result, 'message' => 'Batas permintaan GitHub tercapai. Coba lagi beberapa saat lagi.'];
        }

        if (! $response->successful() || ! is_array($response->json())) {
            return [...$result, 'message' => 'GitHub mengembalikan respons yang tidak dikenali.'];
        }

        $tags = collect($response->json())
            ->map(fn (mixed $tag): ?string => is_array($tag) && is_string($tag['name'] ?? null) ? $tag['name'] : null)
            ->filter(fn (?string $name): bool => $name !== null && preg_match(self::SEMVER_PATTERN, $name) === 1)
            ->values()
            ->all();

        usort($tags, fn (string $a, string $b): int => version_compare($this->normalize($b), $this->normalize($a)));

        $latest = $tags[0] ?? null;

        return [
            ...$result,
            'state' => 'ok',
            'tag' => $latest,
            'url' => $latest !== null ? "https://github.com/{$repository}/releases/tag/{$latest}" : null,
            'message' => $latest === null ? 'Belum ada rilis bertag di repositori.' : null,
        ];
    }

    private function normalize(string $version): string
    {
        return ltrim($version, 'vV');
    }

    private function path(string $file): string
    {
        return rtrim((string) config('updater.state_path'), '/').'/'.$file;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function writeJson(string $file, array $data): void
    {
        $directory = (string) config('updater.state_path');

        if (! File::isDirectory($directory)) {
            throw new UpdateException('Folder updater belum tersedia. Pasang updater host terlebih dahulu.');
        }

        $temporary = $this->path($file.'.tmp');

        if (File::put($temporary, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES).PHP_EOL) === false) {
            throw new UpdateException('Permintaan update gagal ditulis. Periksa izin folder updater.');
        }

        File::move($temporary, $this->path($file));
    }

    /**
     * @return array<string, mixed>
     */
    private function readJson(string $file): array
    {
        $path = $this->path($file);

        if (! File::exists($path)) {
            return [];
        }

        $data = json_decode(File::get($path), true);

        return is_array($data) ? $data : [];
    }

    private function logTail(): string
    {
        $path = $this->path('update.log');

        if (! File::exists($path)) {
            return '';
        }

        $lines = preg_split('/\R/', rtrim(File::get($path))) ?: [];

        return implode("\n", array_slice($lines, -self::LOG_LINES));
    }

    private function stringOrNull(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? $value : null;
    }
}
