import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    CircleAlert,
    CircleCheck,
    CloudDownload,
    ExternalLink,
    LoaderCircle,
    Lock,
    RefreshCw,
    Server,
    TerminalSquare,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import {
    check,
    index as updatesRoute,
    status as statusRoute,
    store,
} from '@/routes/updates';

type Release = {
    state: 'ok' | 'locked' | 'error';
    tag: string | null;
    url: string | null;
    message: string | null;
    checked_at: string;
};

type UpdaterStatus = {
    state: 'idle' | 'queued' | 'running' | 'success' | 'failed' | string;
    step: string | null;
    tag: string | null;
    message: string | null;
    started_at: string | null;
    finished_at: string | null;
    updated_at: string | null;
    updater_online: boolean;
    heartbeat_at: string | null;
    log: string;
};

type PageState = 'available' | 'up_to_date' | 'no_release' | 'locked' | 'error';

const POLL_INTERVAL_MS = 3_000;

const UPDATE_STEPS = [
    'Backup data otomatis (pre-update)',
    'Ambil tag rilis dari GitHub dan checkout',
    'Build ulang image: composer install, halaman React & Vue',
    'Jalankan ulang container dan migrate --force',
];

function formatDate(value: string | null): string {
    if (!value) {
        return '-';
    }

    return new Date(value).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}

function isActive(state: string): boolean {
    return state === 'queued' || state === 'running';
}

export default function UpdatesIndex({
    currentVersion,
    release,
    state,
    repository,
    status: initialStatus,
}: {
    currentVersion: string;
    release: Release;
    state: PageState;
    repository: string;
    status: UpdaterStatus;
}) {
    const { errors } = usePage().props as { errors: Record<string, string> };
    const [status, setStatus] = useState(initialStatus);
    const [restarting, setRestarting] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [checking, setChecking] = useState(false);
    const updateForm = useForm({ tag: release.tag ?? '' });
    const active = isActive(status.state);

    useEffect(() => {
        setStatus(initialStatus);
    }, [initialStatus]);

    useEffect(() => {
        if (!active) {
            return;
        }

        const timer = window.setInterval(async () => {
            try {
                const response = await fetch(statusRoute.url(), {
                    headers: { Accept: 'application/json' },
                });

                if (!response.ok) {
                    throw new Error(String(response.status));
                }

                const next = (await response.json()) as UpdaterStatus;

                setRestarting(false);
                setStatus(next);

                if (next.state === 'success') {
                    router.reload();
                }
            } catch {
                // The app container restarts during an update.
                setRestarting(true);
            }
        }, POLL_INTERVAL_MS);

        return () => window.clearInterval(timer);
    }, [active]);

    function checkNow() {
        router.post(
            check.url(),
            {},
            {
                preserveScroll: true,
                onStart: () => setChecking(true),
                onFinish: () => setChecking(false),
            },
        );
    }

    function startUpdate() {
        updateForm.post(store.url(), {
            preserveScroll: true,
            onSuccess: () => setConfirming(false),
        });
    }

    return (
        <>
            <Head title="Pembaruan aplikasi" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                            Sistem
                        </p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                            Pembaruan aplikasi
                        </h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            Rilis diperiksa dari repositori GitHub{' '}
                            <span className="font-mono">{repository}</span>.
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        className="rounded-full"
                        onClick={checkNow}
                        disabled={checking || active}
                    >
                        <RefreshCw
                            className={`size-4 ${checking ? 'animate-spin' : ''}`}
                        />
                        Cek update
                    </Button>
                </section>

                <InputError message={errors.update} />

                <section className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                            Versi terpasang
                        </p>
                        <p className="mt-3 font-mono text-4xl font-semibold tracking-[-0.04em]">
                            {currentVersion}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                            Terakhir diperiksa {formatDate(release.checked_at)}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <div className="flex items-center justify-between gap-3">
                            <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                Rilis terbaru
                            </p>
                            <StateBadge state={state} />
                        </div>

                        {state === 'locked' ? (
                            <div className="mt-3 flex items-start gap-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
                                    <Lock className="size-5 text-muted-foreground" />
                                </span>
                                <div>
                                    <p className="font-semibold">
                                        Update aplikasi terkunci oleh developer.
                                    </p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        Repositori tidak dapat diakses publik.
                                        Hubungi developer untuk pembaruan.
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <>
                                <p className="mt-3 font-mono text-4xl font-semibold tracking-[-0.04em]">
                                    {release.tag ?? '-'}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                    {release.message && (
                                        <span>{release.message}</span>
                                    )}
                                    {release.url && (
                                        <a
                                            href={release.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
                                        >
                                            Lihat catatan rilis
                                            <ExternalLink className="size-3.5" />
                                        </a>
                                    )}
                                </div>
                            </>
                        )}

                        {state === 'available' && release.tag && (
                            <Button
                                className="mt-5 w-full rounded-xl"
                                onClick={() => setConfirming(true)}
                                disabled={active}
                            >
                                <CloudDownload className="size-4" />
                                Perbarui ke {release.tag}
                            </Button>
                        )}
                    </div>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                    <div className="flex flex-col justify-between gap-3 border-b border-sidebar-border/70 px-5 py-4 sm:flex-row sm:items-center dark:border-sidebar-border">
                        <div className="flex items-center gap-3">
                            <Server className="size-5 text-muted-foreground" />
                            <div>
                                <h2 className="font-semibold">
                                    Updater server
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Pembaruan dijalankan oleh skrip di server
                                    host, bukan dari dalam container.
                                </p>
                            </div>
                        </div>
                        <span
                            className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
                                status.updater_online
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            }`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${status.updater_online ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            />
                            {status.updater_online
                                ? 'Aktif'
                                : 'Tidak terdeteksi'}
                        </span>
                    </div>

                    {status.state !== 'idle' && (
                        <div className="grid gap-3 border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <div className="flex flex-wrap items-center gap-3">
                                <ProgressIcon state={status.state} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">
                                        {progressTitle(status)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {restarting
                                            ? 'Aplikasi sedang dimulai ulang, halaman akan tersambung kembali otomatis…'
                                            : (status.message ??
                                              status.step ??
                                              '')}
                                    </p>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {formatDate(
                                        status.finished_at ??
                                            status.started_at ??
                                            status.updated_at,
                                    )}
                                </p>
                            </div>

                            {status.log && (
                                <pre className="max-h-80 overflow-auto rounded-xl bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-100">
                                    {status.log}
                                </pre>
                            )}
                        </div>
                    )}

                    {!status.updater_online && (
                        <div className="grid gap-3 px-5 py-4 text-sm">
                            <p className="flex items-center gap-2 font-medium">
                                <TerminalSquare className="size-4" />
                                Pasang updater di server (sekali saja)
                            </p>
                            <p className="text-muted-foreground">
                                Jalankan dari folder aplikasi di server. Ubah{' '}
                                <code className="font-mono">
                                    WorkingDirectory
                                </code>{' '}
                                pada file service sesuai lokasi folder aplikasi.
                            </p>
                            <pre className="overflow-x-auto rounded-xl bg-muted p-4 font-mono text-xs leading-relaxed">
                                {[
                                    'chmod 0777 .updater',
                                    'sudo cp docker/updater/buku-tamu-updater.service docker/updater/buku-tamu-updater.timer /etc/systemd/system/',
                                    'sudo systemctl daemon-reload',
                                    'sudo systemctl enable --now buku-tamu-updater.timer',
                                ].join('\n')}
                            </pre>
                            <p className="text-xs text-muted-foreground">
                                Tanpa timer, update juga bisa dijalankan manual:{' '}
                                <code className="font-mono">
                                    sh docker/update.sh{' '}
                                    {release.tag ?? 'v1.0.0'}
                                </code>
                            </p>
                        </div>
                    )}
                </section>
            </div>

            <Dialog open={confirming} onOpenChange={setConfirming}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Perbarui ke {release.tag}?</DialogTitle>
                        <DialogDescription>
                            Aplikasi akan tidak dapat diakses beberapa menit
                            saat container dijalankan ulang.
                        </DialogDescription>
                    </DialogHeader>

                    <ol className="grid gap-2 text-sm">
                        {UPDATE_STEPS.map((step, index) => (
                            <li key={step} className="flex gap-3">
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px]">
                                    {index + 1}
                                </span>
                                {step}
                            </li>
                        ))}
                    </ol>

                    {!status.updater_online && (
                        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                            Updater server belum terdeteksi. Permintaan akan
                            menunggu sampai updater dijalankan di server.
                        </p>
                    )}

                    <InputError message={updateForm.errors.tag} />

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirming(false)}
                            disabled={updateForm.processing}
                        >
                            Batal
                        </Button>
                        <Button
                            onClick={startUpdate}
                            disabled={updateForm.processing}
                        >
                            {updateForm.processing ? (
                                <LoaderCircle className="size-4 animate-spin" />
                            ) : (
                                <CloudDownload className="size-4" />
                            )}
                            Mulai pembaruan
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function progressTitle(status: UpdaterStatus): string {
    switch (status.state) {
        case 'queued':
            return `Menunggu updater server untuk ${status.tag ?? 'rilis baru'}`;
        case 'running':
            return `Memperbarui ke ${status.tag ?? 'rilis baru'}`;
        case 'success':
            return `Berhasil diperbarui ke ${status.tag ?? 'rilis baru'}`;
        case 'failed':
            return `Pembaruan ke ${status.tag ?? 'rilis baru'} gagal`;
        default:
            return 'Status pembaruan';
    }
}

function ProgressIcon({ state }: { state: string }) {
    if (isActive(state)) {
        return <LoaderCircle className="size-5 animate-spin text-sky-600" />;
    }

    if (state === 'success') {
        return <CircleCheck className="size-5 text-emerald-600" />;
    }

    return <CircleAlert className="size-5 text-rose-600" />;
}

function StateBadge({ state }: { state: PageState }) {
    const styles: Record<PageState, [string, string]> = {
        available: [
            'Update tersedia',
            'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        ],
        up_to_date: [
            'Terbaru',
            'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        ],
        no_release: ['Belum ada rilis', 'bg-muted text-muted-foreground'],
        locked: ['Terkunci', 'bg-muted text-muted-foreground'],
        error: [
            'Gagal diperiksa',
            'bg-rose-500/10 text-rose-700 dark:text-rose-300',
        ],
    };
    const [label, className] = styles[state];

    return (
        <span
            className={`rounded-full px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] uppercase ${className}`}
        >
            {label}
        </span>
    );
}

UpdatesIndex.layout = {
    breadcrumbs: [
        {
            title: 'Pembaruan aplikasi',
            href: updatesRoute(),
        },
    ],
};
