import { Head, router, usePage } from '@inertiajs/react';
import {
    CheckCheck,
    Clock3,
    LoaderCircle,
    Megaphone,
    Play,
    UserRound,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { useVisitRealtime } from '@/hooks/use-visit-realtime';
import { index as queue } from '@/routes/queue';
import { complete, recall, start } from '@/routes/queue';
import type { Visit } from '@/types';

function formatTime(value: string | null): string {
    if (!value) {
        return '-';
    }

    return new Date(value).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function QueueIndex({
    waiting,
    serving,
    completed,
}: {
    waiting: Visit[];
    serving: Visit[];
    completed: Visit[];
}) {
    const { errors } = usePage().props;
    const [processing, setProcessing] = useState<number | null>(null);
    const reload = useCallback(
        () => router.reload({ only: ['waiting', 'serving', 'completed'] }),
        [],
    );

    useVisitRealtime(reload);

    function startVisit(visit: Visit) {
        setProcessing(visit.id);
        router.post(
            start.url({ visit: visit.id }),
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessing(null),
            },
        );
    }

    function completeVisit(visit: Visit) {
        setProcessing(visit.id);
        router.post(
            complete.url({ visit: visit.id }),
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessing(null),
            },
        );
    }

    function recallVisit(visit: Visit) {
        setProcessing(visit.id);
        router.post(
            recall.url({ visit: visit.id }),
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessing(null),
            },
        );
    }

    const visitError = errors.visit;

    return (
        <>
            <Head title="Antrean" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Hari ini
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Papan antrean
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Mulai melayani satu tamu dalam satu waktu per
                        department.
                    </p>
                </section>

                {visitError && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
                        {visitError}
                    </div>
                )}

                <div className="grid gap-5 xl:grid-cols-[1.2fr_0.9fr_0.9fr]">
                    <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="flex items-center justify-between border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <div className="flex items-center gap-2">
                                <Clock3 className="size-4 text-muted-foreground" />
                                <h2 className="font-semibold">Menunggu</h2>
                            </div>
                            <span className="rounded-full bg-[#f2c14e] px-2.5 py-1 font-mono text-xs font-semibold text-[#0b2b2a]">
                                {waiting.length}
                            </span>
                        </div>

                        <div className="grid gap-2 p-3">
                            {waiting.length === 0 && (
                                <EmptyState text="Tidak ada tamu menunggu." />
                            )}
                            {waiting.map((visit) => (
                                <article
                                    key={visit.id}
                                    className="flex items-center gap-3 rounded-xl border border-sidebar-border/70 p-3 transition hover:border-foreground/25"
                                >
                                    <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl bg-[#0b2b2a] text-[#f4f1e6]">
                                        <span className="font-mono text-lg leading-none font-semibold">
                                            {String(
                                                visit.queue_number,
                                            ).padStart(3, '0')}
                                        </span>
                                        <span className="mt-1 font-mono text-[8px] tracking-[0.1em] text-[#f2c14e]">
                                            {visit.department?.code}
                                        </span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">
                                            {visit.visitor?.name}
                                        </p>
                                        <p className="truncate text-xs text-muted-foreground">
                                            {visit.purpose}
                                        </p>
                                        <p className="mt-1 text-[10px] text-muted-foreground">
                                            {visit.department?.name} ·{' '}
                                            {formatTime(visit.checked_in_at)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => startVisit(visit)}
                                        disabled={processing !== null}
                                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition hover:bg-foreground/85 disabled:opacity-50"
                                        aria-label={`Mulai layani ${visit.visitor?.name}`}
                                    >
                                        {processing === visit.id ? (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        ) : (
                                            <Play className="size-4" />
                                        )}
                                    </button>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="flex items-center justify-between border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <div className="flex items-center gap-2">
                                <LoaderCircle className="size-4 text-muted-foreground" />
                                <h2 className="font-semibold">Dilayani</h2>
                            </div>
                            <span className="rounded-full bg-foreground px-2.5 py-1 font-mono text-xs font-semibold text-background">
                                {serving.length}
                            </span>
                        </div>

                        <div className="grid gap-2 p-3">
                            {serving.length === 0 && (
                                <EmptyState text="Belum ada yang dilayani." />
                            )}
                            {serving.map((visit) => (
                                <article
                                    key={visit.id}
                                    className="rounded-xl border-2 border-[#0b2b2a] p-4 dark:border-[#f2c14e]"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="font-mono text-3xl font-semibold tracking-[-0.05em]">
                                            {visit.queue_label}
                                        </span>
                                        <span className="rounded-full bg-[#0b2b2a] px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-[#f2c14e] uppercase">
                                            Dilayani
                                        </span>
                                    </div>
                                    <p className="mt-3 font-medium">
                                        {visit.visitor?.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {visit.visitor?.origin}
                                    </p>
                                    <p className="mt-2 text-xs text-muted-foreground">
                                        {visit.purpose}
                                    </p>
                                    <p className="mt-1 text-[10px] text-muted-foreground">
                                        Mulai{' '}
                                        {formatTime(visit.serving_started_at)}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => recallVisit(visit)}
                                        disabled={processing !== null}
                                        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#0b2b2a] text-sm font-medium transition hover:bg-[#0b2b2a]/10 disabled:opacity-50 dark:border-[#f2c14e]"
                                    >
                                        <Megaphone className="size-4" />
                                        Panggil ulang
                                        {visit.call_count ? ` (${visit.call_count}x)` : ''}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => completeVisit(visit)}
                                        disabled={processing !== null}
                                        className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#0b2b2a] text-sm font-medium text-[#f4f1e6] transition hover:bg-[#174544] disabled:opacity-50 dark:bg-[#f2c14e] dark:text-[#0b2b2a]"
                                    >
                                        {processing === visit.id ? (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        ) : (
                                            <CheckCheck className="size-4" />
                                        )}
                                        Selesaikan kunjungan
                                    </button>
                                </article>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="flex items-center justify-between border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <div className="flex items-center gap-2">
                                <CheckCheck className="size-4 text-muted-foreground" />
                                <h2 className="font-semibold">Selesai</h2>
                            </div>
                            <span className="rounded-full bg-muted px-2.5 py-1 font-mono text-xs font-semibold">
                                {completed.length}
                            </span>
                        </div>

                        <div className="grid max-h-[70vh] gap-2 overflow-y-auto p-3">
                            {completed.length === 0 && (
                                <EmptyState text="Belum ada kunjungan selesai." />
                            )}
                            {completed.map((visit) => (
                                <article
                                    key={visit.id}
                                    className="flex items-center gap-3 rounded-xl border border-sidebar-border/70 p-3 opacity-75"
                                >
                                    <span className="font-mono text-sm font-semibold">
                                        {visit.queue_label}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">
                                            {visit.visitor?.name}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground">
                                            Selesai{' '}
                                            {formatTime(visit.completed_at)}
                                        </p>
                                    </div>
                                    <CheckCheck className="size-4 text-emerald-600" />
                                </article>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}

function EmptyState({ text }: { text: string }) {
    return (
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-sidebar-border p-4 text-center text-sm text-muted-foreground">
            <UserRound className="size-5" />
            {text}
        </div>
    );
}

QueueIndex.layout = {
    breadcrumbs: [
        {
            title: 'Antrean',
            href: queue(),
        },
    ],
};
