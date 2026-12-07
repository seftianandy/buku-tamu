import { Head, Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Contact,
    Search,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { index as visitorsRoute } from '@/routes/visitors';
import { show } from '@/routes/visitors';
import type { Visitor } from '@/types';

type Paginator = {
    data: Visitor[];
    links: { url: string | null; label: string; active: boolean }[];
    from: number | null;
    to: number | null;
    total: number;
};

function formatDate(value: string | null | undefined): string {
    if (!value) {
        return 'Belum pernah';
    }

    return new Date(value).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

export default function VisitorsIndex({
    visitors,
    filters,
}: {
    visitors: Paginator;
    filters: { search?: string };
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    function submit(event: React.FormEvent) {
        event.preventDefault();
        router.get(visitorsRoute().url, search ? { search } : {}, {
            preserveState: true,
            replace: true,
        });
    }

    return (
        <>
            <Head title="Data tamu" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Basis data
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Data tamu
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        {visitors.total} tamu terdaftar. Data wajah dapat
                        direset tanpa menghapus riwayat.
                    </p>
                </section>

                <form
                    onSubmit={submit}
                    className="flex max-w-xl items-center gap-2"
                >
                    <label className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari nama, telepon, atau instansi"
                            className="h-10 w-full rounded-xl border border-input bg-background pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                        />
                    </label>
                    <button
                        type="submit"
                        className="inline-flex h-10 items-center rounded-xl bg-foreground px-5 text-sm font-medium text-background"
                    >
                        Cari
                    </button>
                </form>

                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visitors.data.length === 0 && (
                        <div className="col-span-full flex min-h-52 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-sidebar-border text-muted-foreground">
                            <Contact className="size-8" />
                            <p className="font-medium">Tamu tidak ditemukan.</p>
                            <p className="text-sm">
                                Coba kata kunci lain atau daftarkan lewat kiosk.
                            </p>
                        </div>
                    )}

                    {visitors.data.map((visitor) => (
                        <Link
                            key={visitor.id}
                            href={show({ visitor: visitor.id })}
                            className="group flex gap-4 rounded-2xl border border-sidebar-border/70 bg-card p-4 transition hover:border-foreground/30 dark:border-sidebar-border"
                        >
                            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                                {visitor.photo_path ? (
                                    <img
                                        src={`/visitors/${visitor.id}/photo`}
                                        alt={visitor.name}
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <UserRound className="size-6 text-muted-foreground" />
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold group-hover:underline">
                                    {visitor.name}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">
                                    {visitor.origin}
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {visitor.phone}
                                </p>
                                <div className="mt-3 flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground uppercase">
                                    <span>
                                        {visitor.visits_this_year_count ?? 0}{' '}
                                        kunjungan tahun ini
                                    </span>
                                    <span>
                                        {formatDate(visitor.latest_visit_at)}
                                    </span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </section>

                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                        {visitors.from ?? 0}–{visitors.to ?? 0} dari{' '}
                        {visitors.total}
                    </p>
                    <div className="flex items-center gap-1">
                        {visitors.links.map((link, index) =>
                            link.url ? (
                                <Link
                                    key={index}
                                    href={link.url}
                                    preserveScroll
                                    className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs transition ${
                                        link.active
                                            ? 'bg-foreground text-background'
                                            : 'hover:bg-muted'
                                    }`}
                                    dangerouslySetInnerHTML={{
                                        __html: link.label,
                                    }}
                                />
                            ) : (
                                <span
                                    key={index}
                                    className="flex size-8 items-center justify-center text-muted-foreground/40"
                                >
                                    {index === 0 ? (
                                        <ChevronLeft className="size-4" />
                                    ) : (
                                        <ChevronRight className="size-4" />
                                    )}
                                </span>
                            ),
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

VisitorsIndex.layout = {
    breadcrumbs: [
        {
            title: 'Data tamu',
            href: visitorsRoute(),
        },
    ],
};
