import { Head, Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Contact,
    Search,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import ExportButtons from '@/components/export-buttons';
import { exportMethod, index as visitorsRoute } from '@/routes/visitors';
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
    pdfRowLimit,
}: {
    visitors: Paginator;
    filters: { search?: string };
    pdfRowLimit: number;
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
                <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                    <div>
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
                    </div>
                    <ExportButtons
                        excelUrl={exportMethod.url('xlsx', {
                            query: filters.search
                                ? { search: filters.search }
                                : {},
                        })}
                        pdfUrl={exportMethod.url('pdf', {
                            query: filters.search
                                ? { search: filters.search }
                                : {},
                        })}
                        total={visitors.total}
                        pdfRowLimit={pdfRowLimit}
                    />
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

                <section className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] text-left text-sm">
                            <thead className="border-b border-sidebar-border/70 bg-muted/40 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase dark:border-sidebar-border">
                                <tr>
                                    <th className="w-12 px-4 py-3">No</th>
                                    <th className="px-4 py-3">Tamu</th>
                                    <th className="px-4 py-3">Telepon</th>
                                    <th className="px-4 py-3">
                                        Instansi / asal
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Kunjungan {new Date().getFullYear()}
                                    </th>
                                    <th className="px-4 py-3">
                                        Terakhir datang
                                    </th>
                                    <th className="px-4 py-3">Terdaftar</th>
                                    <th className="px-4 py-3 text-right">
                                        <span className="sr-only">Aksi</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {visitors.data.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="px-4 py-16">
                                            <div className="flex flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                                                <Contact className="size-8" />
                                                <p className="font-medium">
                                                    Tamu tidak ditemukan.
                                                </p>
                                                <p className="text-sm">
                                                    Coba kata kunci lain atau
                                                    daftarkan lewat kiosk.
                                                </p>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                                {visitors.data.map((visitor, index) => (
                                    <tr
                                        key={visitor.id}
                                        className="border-b border-sidebar-border/50 transition-colors last:border-0 hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                                            {(visitors.from ?? 1) + index}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Link
                                                href={show({
                                                    visitor: visitor.id,
                                                })}
                                                className="group flex items-center gap-3"
                                            >
                                                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                                                    {visitor.photo_path ? (
                                                        <img
                                                            src={`/visitors/${visitor.id}/photo`}
                                                            alt={visitor.name}
                                                            loading="lazy"
                                                            className="size-full object-cover"
                                                        />
                                                    ) : (
                                                        <UserRound className="size-5 text-muted-foreground" />
                                                    )}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block max-w-56 truncate font-medium group-hover:underline">
                                                        {visitor.name}
                                                    </span>
                                                    {visitor.email && (
                                                        <span className="block max-w-56 truncate text-xs text-muted-foreground">
                                                            {visitor.email}
                                                        </span>
                                                    )}
                                                </span>
                                            </Link>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                                            {visitor.phone}
                                        </td>
                                        <td className="max-w-56 truncate px-4 py-3 text-muted-foreground">
                                            {visitor.origin}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                                            {visitor.visits_this_year_count ??
                                                0}
                                        </td>
                                        <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground">
                                            {formatDate(
                                                visitor.latest_visit_at,
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground">
                                            {formatDate(visitor.created_at)}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Link
                                                href={show({
                                                    visitor: visitor.id,
                                                })}
                                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-sidebar-border/70 px-3 text-xs font-medium transition hover:bg-muted dark:border-sidebar-border"
                                            >
                                                Detail
                                                <ChevronRight className="size-3.5" />
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col items-center justify-between gap-3 border-t border-sidebar-border/70 px-4 py-3 sm:flex-row dark:border-sidebar-border">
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
                </section>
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
