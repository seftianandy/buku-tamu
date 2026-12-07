import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowDownToLine,
    ChevronLeft,
    ChevronRight,
    Filter,
    Search,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { index as visitsRoute } from '@/routes/visits';
import { exportMethod } from '@/routes/visits';
import type { Department, Visit } from '@/types';

type Filters = {
    year?: string;
    status?: string;
    department_id?: string;
    search?: string;
};

type Paginator = {
    data: Visit[];
    links: { url: string | null; label: string; active: boolean }[];
    from: number | null;
    to: number | null;
    total: number;
};

const statusStyles: Record<string, string> = {
    waiting: 'bg-[#f2c14e] text-[#0b2b2a]',
    serving: 'bg-[#0b2b2a] text-[#f4f1e6]',
    completed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
};

const statusLabels: Record<string, string> = {
    waiting: 'Menunggu',
    serving: 'Dilayani',
    completed: 'Selesai',
};

function formatDateTime(value: string | null): string {
    if (!value) {
        return '-';
    }

    return new Date(value).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function cleanFilters(filters: Filters): Record<string, string> {
    return Object.fromEntries(
        Object.entries(filters).filter(
            ([, value]) => value !== undefined && value !== '',
        ),
    ) as Record<string, string>;
}

export default function VisitsIndex({
    visits,
    filters,
    years,
    departments,
    statuses,
}: {
    visits: Paginator;
    filters: Filters;
    years: number[];
    departments: Department[];
    statuses: string[];
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    function applyFilters(next: Filters) {
        router.get(visitsRoute().url, cleanFilters(next), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    }

    const exportUrl = exportMethod.url({
        query: cleanFilters({ ...filters, search }),
    });

    return (
        <>
            <Head title="Riwayat kunjungan" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                            Arsip
                        </p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                            Riwayat kunjungan
                        </h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            {visits.total} kunjungan tercatat.
                        </p>
                    </div>
                    <a
                        href={exportUrl}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition hover:bg-foreground/85"
                    >
                        <ArrowDownToLine className="size-4" />
                        Unduh CSV
                    </a>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card p-4 dark:border-sidebar-border">
                    <form
                        className="grid gap-3 lg:grid-cols-[1fr_180px_180px_180px_auto]"
                        onSubmit={(event) => {
                            event.preventDefault();
                            applyFilters({ ...filters, search });
                        }}
                    >
                        <label className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Cari nama, instansi, atau telepon"
                                className="h-10 w-full rounded-xl border border-input bg-background pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                            />
                        </label>

                        <select
                            value={filters.year ?? ''}
                            onChange={(event) =>
                                applyFilters({
                                    ...filters,
                                    year: event.target.value,
                                })
                            }
                            className="h-10 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                            aria-label="Filter tahun"
                        >
                            <option value="">Semua tahun</option>
                            {years.map((year) => (
                                <option key={year} value={year}>
                                    {year}
                                </option>
                            ))}
                        </select>

                        <select
                            value={filters.status ?? ''}
                            onChange={(event) =>
                                applyFilters({
                                    ...filters,
                                    status: event.target.value,
                                })
                            }
                            className="h-10 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                            aria-label="Filter status"
                        >
                            <option value="">Semua status</option>
                            {statuses.map((status) => (
                                <option key={status} value={status}>
                                    {statusLabels[status] ?? status}
                                </option>
                            ))}
                        </select>

                        {departments.length > 0 ? (
                            <select
                                value={filters.department_id ?? ''}
                                onChange={(event) =>
                                    applyFilters({
                                        ...filters,
                                        department_id: event.target.value,
                                    })
                                }
                                className="h-10 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                aria-label="Filter department"
                            >
                                <option value="">Semua department</option>
                                {departments.map((department) => (
                                    <option
                                        key={department.id}
                                        value={department.id}
                                    >
                                        {department.name}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="hidden lg:block" />
                        )}

                        <Button type="submit" className="h-10 rounded-xl">
                            <Filter className="size-4" />
                            Terapkan
                        </Button>
                    </form>
                </section>

                <section className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[840px] text-left text-sm">
                            <thead className="border-b border-sidebar-border/70 bg-muted/40 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase dark:border-sidebar-border">
                                <tr>
                                    <th className="px-4 py-3">Antrean</th>
                                    <th className="px-4 py-3">Tamu</th>
                                    <th className="px-4 py-3">Keperluan</th>
                                    <th className="px-4 py-3">Department</th>
                                    <th className="px-4 py-3">Check-in</th>
                                    <th className="px-4 py-3">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visits.data.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-16 text-center text-muted-foreground"
                                        >
                                            Tidak ada kunjungan yang cocok.
                                        </td>
                                    </tr>
                                )}
                                {visits.data.map((visit) => (
                                    <tr
                                        key={visit.id}
                                        className="border-b border-sidebar-border/50 last:border-0"
                                    >
                                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                                            {visit.queue_label}
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium">
                                                {visit.visitor?.name}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {visit.visitor?.origin}
                                            </p>
                                        </td>
                                        <td className="max-w-52 truncate px-4 py-3 text-muted-foreground">
                                            {visit.purpose}
                                        </td>
                                        <td className="px-4 py-3">
                                            {visit.department?.name}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {formatDateTime(
                                                visit.checked_in_at,
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`rounded-full px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] uppercase ${statusStyles[visit.status]}`}
                                            >
                                                {visit.status_label}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col items-center justify-between gap-3 border-t border-sidebar-border/70 px-4 py-3 sm:flex-row dark:border-sidebar-border">
                        <p className="text-xs text-muted-foreground">
                            {visits.from ?? 0}–{visits.to ?? 0} dari{' '}
                            {visits.total}
                        </p>
                        <div className="flex items-center gap-1">
                            {visits.links.map((link, index) => {
                                if (!link.url) {
                                    return (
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
                                    );
                                }

                                return (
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
                                );
                            })}
                        </div>
                    </div>
                </section>
            </div>
        </>
    );
}

VisitsIndex.layout = {
    breadcrumbs: [
        {
            title: 'Riwayat',
            href: visitsRoute(),
        },
    ],
};
