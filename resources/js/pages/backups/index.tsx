import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    DatabaseBackup,
    Download,
    History,
    LoaderCircle,
    RotateCcw,
    ShieldAlert,
    Trash2,
    Upload,
} from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { destroy, download, restore, store, upload } from '@/routes/backups';

type BackupRecord = {
    name: string;
    size: number;
    created_at: string;
    counts: Record<string, number>;
    files: number;
    is_pre_restore: boolean;
};

const summaryLabels: [table: string, label: string][] = [
    ['visitors', 'tamu'],
    ['visits', 'kunjungan'],
    ['users', 'pengguna'],
];

function formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(value: string): string {
    return new Date(value).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}

export default function BackupsIndex({
    backups,
    confirmationPhrase,
}: {
    backups: BackupRecord[];
    confirmationPhrase: string;
}) {
    const { errors } = usePage().props as { errors: Record<string, string> };
    const [creating, setCreating] = useState(false);
    const [restoring, setRestoring] = useState<BackupRecord | null>(null);
    const uploadForm = useForm<{ backup: File | null }>({ backup: null });
    const restoreForm = useForm({ confirmation: '' });

    function createBackup() {
        router.post(
            store.url(),
            {},
            {
                preserveScroll: true,
                onStart: () => setCreating(true),
                onFinish: () => setCreating(false),
            },
        );
    }

    function submitUpload(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        uploadForm.post(upload.url(), {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: () => {
                uploadForm.reset();
                (event.target as HTMLFormElement).reset();
            },
        });
    }

    function removeBackup(backup: BackupRecord) {
        if (!window.confirm(`Hapus backup ${backup.name}?`)) {
            return;
        }

        router.delete(destroy.url({ backup: backup.name }), {
            preserveScroll: true,
        });
    }

    function openRestore(backup: BackupRecord) {
        restoreForm.reset();
        restoreForm.clearErrors();
        setRestoring(backup);
    }

    function submitRestore(event: React.FormEvent) {
        event.preventDefault();

        if (!restoring) {
            return;
        }

        restoreForm.post(restore.url({ backup: restoring.name }), {
            preserveScroll: true,
            onError: () => undefined,
        });
    }

    return (
        <>
            <Head title="Backup & restore" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                            Administrasi
                        </p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                            Backup &amp; restore
                        </h1>
                        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                            Satu file backup berisi seluruh data (tamu,
                            kunjungan, department, iklan, pengguna, konfigurasi)
                            beserta foto wajah tamu dan file iklan.
                        </p>
                    </div>
                    <Button onClick={createBackup} disabled={creating}>
                        {creating ? (
                            <LoaderCircle className="animate-spin" />
                        ) : (
                            <DatabaseBackup />
                        )}
                        Buat backup sekarang
                    </Button>
                </section>

                <InputError message={errors.backup_action} />

                <section className="grid gap-5 xl:grid-cols-[360px_1fr]">
                    <div className="grid h-fit gap-5">
                        <form
                            onSubmit={submitUpload}
                            className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                        >
                            <h2 className="font-semibold">Unggah backup</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Gunakan file .zip yang diunduh dari halaman ini
                                (maksimal 500 MB).
                            </p>
                            <div className="mt-4 grid gap-1.5">
                                <Label htmlFor="backup">File backup</Label>
                                <Input
                                    id="backup"
                                    type="file"
                                    accept=".zip,application/zip"
                                    onChange={(event) =>
                                        uploadForm.setData(
                                            'backup',
                                            event.target.files?.[0] ?? null,
                                        )
                                    }
                                />
                                <InputError
                                    message={uploadForm.errors.backup}
                                />
                            </div>
                            <Button
                                type="submit"
                                variant="outline"
                                className="mt-4 w-full"
                                disabled={
                                    !uploadForm.data.backup ||
                                    uploadForm.processing
                                }
                            >
                                {uploadForm.processing ? (
                                    <LoaderCircle className="animate-spin" />
                                ) : (
                                    <Upload />
                                )}
                                Unggah
                            </Button>
                        </form>

                        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm">
                            <p className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="size-4" />
                                Penting
                            </p>
                            <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-muted-foreground">
                                <li>
                                    Data wajah dan token tersimpan terenkripsi.
                                    Backup hanya bisa dipulihkan di server
                                    dengan <code>APP_KEY</code> yang sama.
                                </li>
                                <li>
                                    Simpan salinan backup di luar server
                                    (unduh), karena file juga ada di server ini.
                                </li>
                                <li>
                                    Restore mengganti semua data. Snapshot data
                                    saat ini dibuat otomatis sebelumnya.
                                </li>
                            </ul>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="flex items-center justify-between border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <h2 className="font-semibold">Backup tersimpan</h2>
                            <span className="text-sm text-muted-foreground">
                                {backups.length} file
                            </span>
                        </div>

                        {backups.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 px-5 py-14 text-center text-sm text-muted-foreground">
                                <History className="size-8 opacity-50" />
                                Belum ada backup. Buat backup pertama dengan
                                tombol di atas.
                            </div>
                        ) : (
                            <ul className="divide-y divide-sidebar-border/70 dark:divide-sidebar-border">
                                {backups.map((backup) => (
                                    <li
                                        key={backup.name}
                                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                                    >
                                        <div className="min-w-0">
                                            <p className="flex flex-wrap items-center gap-2 font-medium">
                                                {formatDate(backup.created_at)}
                                                {backup.is_pre_restore && (
                                                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                                                        Snapshot sebelum restore
                                                    </span>
                                                )}
                                            </p>
                                            <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                                                {backup.name}
                                            </p>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {formatSize(backup.size)}
                                                {summaryLabels.map(
                                                    ([table, label]) =>
                                                        ` · ${backup.counts[table] ?? 0} ${label}`,
                                                )}
                                                {` · ${backup.files} file`}
                                            </p>
                                        </div>
                                        <div className="flex gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                            >
                                                <a
                                                    href={download.url({
                                                        backup: backup.name,
                                                    })}
                                                >
                                                    <Download />
                                                    Unduh
                                                </a>
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    openRestore(backup)
                                                }
                                            >
                                                <RotateCcw />
                                                Pulihkan
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() =>
                                                    removeBackup(backup)
                                                }
                                                aria-label={`Hapus ${backup.name}`}
                                            >
                                                <Trash2 />
                                            </Button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </section>
            </div>

            <Dialog
                open={restoring !== null}
                onOpenChange={(open) => {
                    if (!open && !restoreForm.processing) {
                        setRestoring(null);
                    }
                }}
            >
                <DialogContent>
                    <form onSubmit={submitRestore} className="grid gap-4">
                        <DialogHeader>
                            <DialogTitle>
                                Pulihkan data dari backup?
                            </DialogTitle>
                            <DialogDescription>
                                Semua data saat ini akan diganti dengan isi
                                backup{' '}
                                {restoring && formatDate(restoring.created_at)}.
                                Snapshot data saat ini dibuat otomatis lebih
                                dulu. Setelah selesai, semua pengguna termasuk
                                Anda harus login ulang.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="grid gap-1.5">
                            <Label htmlFor="confirmation">
                                Ketik <strong>{confirmationPhrase}</strong>{' '}
                                untuk melanjutkan
                            </Label>
                            <Input
                                id="confirmation"
                                autoComplete="off"
                                value={restoreForm.data.confirmation}
                                onChange={(event) =>
                                    restoreForm.setData(
                                        'confirmation',
                                        event.target.value,
                                    )
                                }
                            />
                            <InputError
                                message={
                                    restoreForm.errors.confirmation ??
                                    errors.backup_action
                                }
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRestoring(null)}
                                disabled={restoreForm.processing}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={
                                    restoreForm.processing ||
                                    restoreForm.data.confirmation !==
                                        confirmationPhrase
                                }
                            >
                                {restoreForm.processing ? (
                                    <LoaderCircle className="animate-spin" />
                                ) : (
                                    <RotateCcw />
                                )}
                                Pulihkan data
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
