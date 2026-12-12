<?php

namespace App\Console\Commands;

use App\Exceptions\BackupException;
use App\Services\BackupService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('backup:create {--prefix=buku-tamu-backup : Awalan nama file (huruf kecil, angka, tanda hubung)}')]
#[Description('Buat backup data lengkap (tabel database dan file privat)')]
class BackupCreateCommand extends Command
{
    public function handle(BackupService $backups): int
    {
        $prefix = (string) $this->option('prefix');

        if (preg_match('/^[a-z0-9-]+$/', $prefix) !== 1) {
            $this->error('Prefix hanya boleh berisi huruf kecil, angka, dan tanda hubung.');

            return self::FAILURE;
        }

        try {
            $name = $backups->create($prefix);
        } catch (BackupException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info("Backup dibuat: {$name}");

        return self::SUCCESS;
    }
}
