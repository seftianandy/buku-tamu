<?php

namespace App\Services;

use App\Exceptions\BackupException;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;
use ZipArchive;

/**
 * Creates and restores full backups: every application table as JSON Lines plus
 * the private files (visitor photos, advertisements), packed in one ZIP archive.
 *
 * Column values are copied raw, so encrypted columns stay encrypted and can only
 * be restored by an installation that uses the same APP_KEY.
 */
class BackupService
{
    public const FORMAT_VERSION = 1;

    public const DIRECTORY = 'backups';

    /**
     * Tables in foreign key order: parents first. Restoring deletes in reverse.
     *
     * @var list<string>
     */
    public const TABLES = [
        'departments',
        'users',
        'passkeys',
        'visitors',
        'visits',
        'print_jobs',
        'advertisements',
        'settings',
    ];

    /**
     * Directories on the local disk that are included in a backup.
     *
     * @var list<string>
     */
    public const FILE_DIRECTORIES = ['visitor-photos', 'advertisements'];

    private const NAME_PATTERN = '/^[a-z0-9-]+\.zip$/';

    private const INSERT_CHUNK_SIZE = 500;

    /**
     * Create a backup archive and return its file name.
     */
    public function create(string $prefix = 'buku-tamu-backup'): string
    {
        $disk = $this->disk();
        $disk->makeDirectory(self::DIRECTORY);

        $name = sprintf('%s-%s-%s.zip', $prefix, now()->format('Ymd-His'), Str::lower(Str::random(4)));
        $path = $disk->path(self::DIRECTORY.'/'.$name);
        $temporaryFiles = [];

        $zip = new ZipArchive;

        if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new BackupException('File backup tidak dapat dibuat di server.');
        }

        try {
            $counts = [];

            foreach (self::TABLES as $table) {
                [$temporaryFiles[], $counts[$table]] = $this->exportTable($table);
                $zip->addFile(end($temporaryFiles), "tables/{$table}.jsonl");
            }

            $files = [];

            foreach (self::FILE_DIRECTORIES as $directory) {
                foreach ($disk->allFiles($directory) as $file) {
                    $zip->addFile($disk->path($file), 'files/'.$file);
                    $files[] = $file;
                }
            }

            $zip->addFromString('manifest.json', (string) json_encode([
                'format_version' => self::FORMAT_VERSION,
                'app_name' => config('app.name'),
                'created_at' => now()->toIso8601String(),
                'app_key_fingerprint' => $this->appKeyFingerprint(),
                'counts' => $counts,
                'files' => count($files),
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

            if (! $zip->close()) {
                throw new BackupException('File backup gagal ditulis.');
            }
        } catch (Throwable $exception) {
            @$zip->close();
            $disk->delete(self::DIRECTORY.'/'.$name);

            throw $exception;
        } finally {
            array_map(fn (string $file) => @unlink($file), $temporaryFiles);
        }

        return $name;
    }

    /**
     * List stored backups, newest first.
     *
     * @return list<array{name: string, size: int, created_at: string, counts: array<string, int>, files: int, is_pre_restore: bool}>
     */
    public function all(): array
    {
        $disk = $this->disk();

        $backups = collect($disk->files(self::DIRECTORY))
            ->map(fn (string $file) => basename($file))
            ->filter(fn (string $name) => preg_match(self::NAME_PATTERN, $name) === 1)
            ->map(function (string $name) use ($disk): array {
                $path = self::DIRECTORY.'/'.$name;
                $manifest = $this->tryReadManifest($disk->path($path));

                $createdAt = $manifest['created_at'] ?? null;
                $counts = $manifest['counts'] ?? null;
                $files = $manifest['files'] ?? null;

                return [
                    'name' => $name,
                    'size' => $disk->size($path),
                    'created_at' => is_string($createdAt)
                        ? $createdAt
                        : Carbon::createFromTimestamp($disk->lastModified($path))->toIso8601String(),
                    'counts' => is_array($counts) ? $this->normalizeCounts($counts) : [],
                    'files' => is_int($files) ? $files : 0,
                    'is_pre_restore' => str_starts_with($name, 'pre-restore-'),
                ];
            })
            ->sortByDesc('created_at')
            ->all();

        return array_values($backups);
    }

    /**
     * @param  array<mixed>  $counts
     * @return array<string, int>
     */
    private function normalizeCounts(array $counts): array
    {
        $normalized = [];

        foreach (self::TABLES as $table) {
            $normalized[$table] = is_int($counts[$table] ?? null) ? $counts[$table] : 0;
        }

        return $normalized;
    }

    /**
     * Absolute path of a stored backup.
     */
    public function path(string $name): string
    {
        return $this->disk()->path($this->relativePath($name));
    }

    public function exists(string $name): bool
    {
        return preg_match(self::NAME_PATTERN, $name) === 1
            && $this->disk()->exists(self::DIRECTORY.'/'.$name);
    }

    public function delete(string $name): void
    {
        $this->disk()->delete($this->relativePath($name));
    }

    /**
     * Store an uploaded archive after checking that it is a valid backup.
     */
    public function import(string $uploadedPath): string
    {
        $this->readManifest($uploadedPath);

        $disk = $this->disk();
        $disk->makeDirectory(self::DIRECTORY);

        $name = sprintf('uploaded-%s-%s.zip', now()->format('Ymd-His'), Str::lower(Str::random(4)));

        if (! File::copy($uploadedPath, $disk->path(self::DIRECTORY.'/'.$name))) {
            throw new BackupException('File backup gagal disimpan.');
        }

        return $name;
    }

    /**
     * Replace all application data and files with the contents of a stored backup.
     * A "pre-restore" snapshot of the current data is created first.
     */
    public function restore(string $name): void
    {
        $archivePath = $this->path($name);
        $manifest = $this->readManifest($archivePath);

        if (! hash_equals($this->appKeyFingerprint(), (string) ($manifest['app_key_fingerprint'] ?? ''))) {
            throw new BackupException('Backup ini dibuat dengan APP_KEY berbeda. Data terenkripsi (wajah tamu, token) tidak akan terbaca, sehingga restore dibatalkan.');
        }

        $zip = $this->openArchive($archivePath);
        $disk = $this->disk();
        $staging = 'restore-'.Str::lower(Str::random(12));

        try {
            $this->extractFiles($zip, $staging);
            $this->create('pre-restore');

            DB::transaction(function () use ($zip): void {
                foreach (array_reverse(self::TABLES) as $table) {
                    DB::table($table)->delete();
                }

                foreach (self::TABLES as $table) {
                    $this->importTable($zip, $table);
                }

                DB::table('sessions')->delete();
            });

            foreach (self::FILE_DIRECTORIES as $directory) {
                $disk->deleteDirectory($directory);

                if ($disk->exists("{$staging}/{$directory}")) {
                    File::moveDirectory($disk->path("{$staging}/{$directory}"), $disk->path($directory));
                }
            }
        } finally {
            $zip->close();
            $disk->deleteDirectory($staging);
        }

        $this->resetSequences();
        FaceRecognitionService::forgetIndex();
        Cache::forget(SettingsService::CACHE_KEY);
    }

    /**
     * @return array{0: string, 1: int} temporary JSON Lines file and row count
     */
    private function exportTable(string $table): array
    {
        $file = tempnam(sys_get_temp_dir(), "backup-{$table}-");
        $handle = $file !== false ? fopen($file, 'w') : false;

        if ($file === false || $handle === false) {
            throw new BackupException('Folder sementara server tidak dapat ditulis.');
        }

        $count = 0;

        try {
            foreach (DB::table($table)->orderBy('id')->lazy(self::INSERT_CHUNK_SIZE) as $row) {
                fwrite($handle, json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n");
                $count++;
            }
        } finally {
            fclose($handle);
        }

        return [$file, $count];
    }

    private function importTable(ZipArchive $zip, string $table): void
    {
        $stream = $zip->getStream("tables/{$table}.jsonl");

        if ($stream === false) {
            throw new BackupException("Data tabel {$table} tidak ditemukan di backup.");
        }

        $chunk = [];

        try {
            while (($line = fgets($stream)) !== false) {
                if (trim($line) === '') {
                    continue;
                }

                $row = json_decode($line, true);

                if (! is_array($row)) {
                    throw new BackupException("Data tabel {$table} di backup rusak.");
                }

                $chunk[] = $row;

                if (count($chunk) >= self::INSERT_CHUNK_SIZE) {
                    DB::table($table)->insert($chunk);
                    $chunk = [];
                }
            }

            if ($chunk !== []) {
                DB::table($table)->insert($chunk);
            }
        } finally {
            fclose($stream);
        }
    }

    /**
     * Copy the archived files into a staging directory so a broken archive is
     * detected before any data is touched.
     */
    private function extractFiles(ZipArchive $zip, string $staging): void
    {
        $directories = implode('|', array_map('preg_quote', self::FILE_DIRECTORIES));
        $disk = $this->disk();

        for ($index = 0; $index < $zip->numFiles; $index++) {
            $entry = (string) $zip->getNameIndex($index);

            // Only "files/<known directory>/<plain file name>": blocks path traversal (zip slip).
            if (preg_match("#^files/({$directories})/([A-Za-z0-9._-]+)$#", $entry, $matches) !== 1) {
                continue;
            }

            $stream = $zip->getStream($entry);

            if ($stream === false || ! $disk->writeStream("{$staging}/{$matches[1]}/{$matches[2]}", $stream)) {
                throw new BackupException("File {$entry} di backup tidak dapat dibaca.");
            }

            fclose($stream);
        }
    }

    /**
     * PostgreSQL sequences keep their old value after rows are inserted with
     * explicit ids; move them past the restored ids.
     */
    private function resetSequences(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::TABLES as $table) {
            DB::statement(
                "SELECT setval(pg_get_serial_sequence(?, 'id'), COALESCE((SELECT MAX(id) FROM \"{$table}\"), 1), (SELECT MAX(id) IS NOT NULL FROM \"{$table}\"))",
                [$table],
            );
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function readManifest(string $archivePath): array
    {
        $zip = $this->openArchive($archivePath);

        try {
            $manifest = json_decode((string) $zip->getFromName('manifest.json'), true);

            if (! is_array($manifest) || ($manifest['format_version'] ?? null) !== self::FORMAT_VERSION) {
                throw new BackupException('File ini bukan backup Buku Tamu yang valid.');
            }

            foreach (self::TABLES as $table) {
                if ($zip->locateName("tables/{$table}.jsonl") === false) {
                    throw new BackupException("Backup tidak lengkap: data tabel {$table} tidak ada.");
                }
            }

            return $manifest;
        } finally {
            $zip->close();
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    private function tryReadManifest(string $archivePath): ?array
    {
        try {
            return $this->readManifest($archivePath);
        } catch (BackupException) {
            return null;
        }
    }

    private function openArchive(string $archivePath): ZipArchive
    {
        $zip = new ZipArchive;

        if ($zip->open($archivePath, ZipArchive::RDONLY) !== true) {
            throw new BackupException('File backup tidak dapat dibuka atau rusak.');
        }

        return $zip;
    }

    private function relativePath(string $name): string
    {
        if (! $this->exists($name)) {
            throw new BackupException('Backup tidak ditemukan.');
        }

        return self::DIRECTORY.'/'.$name;
    }

    private function appKeyFingerprint(): string
    {
        return hash('sha256', (string) config('app.key'));
    }

    private function disk(): FilesystemAdapter
    {
        /** @var FilesystemAdapter */
        return Storage::disk('local');
    }
}
