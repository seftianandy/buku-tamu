import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    CheckCheck,
    Clock3,
    History,
    ListOrdered,
    UsersRound,
} from 'lucide-react';
import { useCallback } from 'react';
import TopVisitorsChart from '@/components/dashboard/top-visitors-chart';
import type { TopVisitor } from '@/components/dashboard/top-visitors-chart';
import VisitChart from '@/components/dashboard/visit-chart';
import type { ChartPoint } from '@/components/dashboard/visit-chart';
import RealtimeStatus from '@/components/realtime-status';
import { useVisitRealtime } from '@/hooks/use-visit-realtime';
import { dashboard } from '@/routes';
import { index as queue } from '@/routes/queue';
import { index as visits } from '@/routes/visits';

type Stats = {
    today: number;
    year: number;
    waiting: number;
    serving: number;
    completed: number;
};

type Period = 'today' | 'week' | 'month' | 'year';

const PERIODS: { value: Period; label: string; caption: string }[] = [
    { value: 'today', label: 'Hari ini', caption: 'per jam, hari ini' },
    { value: 'week', label: 'Minggu ini', caption: 'per hari, minggu ini' },
    { value: 'month', label: 'Bulan ini', caption: 'per tanggal, bulan ini' },
    { value: 'year', label: 'Tahun ini', caption: 'per bulan, tahun ini' },
];

const CHART_PROPS = ['period', 'visitChart', 'topVisitors'];

type DepartmentSummary = {
    id: number;
    name: string;
    code: string;
    is_active: boolean;
    today_count: number;
    waiting_count: number;
    serving_count: number;
};

export default function Dashboard({
    stats,
    departments,
    period,
    visitChart,
    topVisitors,
}: {
    stats: Stats;
    departments: DepartmentSummary[];
    period: Period;
    visitChart: { total: number; points: ChartPoint[] };
    topVisitors: TopVisitor[];
}) {
    const reload = useCallback(
        () => router.reload({ only: ['stats', 'departments', ...CHART_PROPS] }),
        [],
    );

    const activePeriod =
        PERIODS.find((option) => option.value === period) ?? PERIODS[2];

    function changePeriod(next: Period) {
        router.get(dashboard().url, next === 'month' ? {} : { period: next }, {
            only: CHART_PROPS,
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    }

    useVisitRealtime(reload);

    const cards = [
        {
            label: 'Tamu hari ini',
            value: stats.today,
            icon: UsersRound,
            note: `${stats.year} kunjungan tahun ini`,
        },
        {
            label: 'Menunggu',
            value: stats.waiting,
            icon: Clock3,
            note: 'Belum dipanggil',
        },
        {
            label: 'Dilayani',
            value: stats.serving,
            icon: ListOrdered,
            note: 'Sedang berlangsung',
        },
        {
            label: 'Selesai',
            value: stats.completed,
            icon: CheckCheck,
            note: 'Sudah selesai hari ini',
        },
    ];

    return (
        <>
            <Head title="Dashboard" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                    <div>
                        <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                            Meja depan
                        </p>
                        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                            Ringkasan hari ini
                        </h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            {new Intl.DateTimeFormat('id-ID', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            }).format(new Date())}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <RealtimeStatus />
                        <Link
                            href={queue()}
                            className="inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition hover:bg-foreground/85"
                        >
                            Buka antrean
                            <ArrowRight className="size-4" />
                        </Link>
                    </div>
                </section>

                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {cards.map((card) => (
                        <div
                            key={card.label}
                            className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                        >
                            <div className="flex items-center justify-between">
                                <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                    {card.label}
                                </p>
                                <card.icon className="size-4 text-muted-foreground" />
                            </div>
                            <p className="mt-4 font-mono text-5xl font-semibold tracking-[-0.06em] tabular-nums">
                                {card.value}
                            </p>
                            <p className="mt-2 text-xs text-muted-foreground">
                                {card.note}
                            </p>
                        </div>
                    ))}
                </section>

                <section className="flex flex-col gap-3">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="text-lg font-semibold">
                                Statistik kunjungan
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Grafik dan peringkat mengikuti periode yang
                                dipilih.
                            </p>
                        </div>
                        <div
                            role="radiogroup"
                            aria-label="Periode statistik"
                            className="inline-flex w-fit rounded-full border border-sidebar-border/70 bg-card p-1 dark:border-sidebar-border"
                        >
                            {PERIODS.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={option.value === period}
                                    onClick={() => changePeriod(option.value)}
                                    className={`h-8 rounded-full px-3.5 text-xs font-medium transition ${
                                        option.value === period
                                            ? 'bg-foreground text-background'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                        <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                            <div className="mb-4 flex items-start justify-between gap-3">
                                <div>
                                    <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                        Jumlah kunjungan
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {activePeriod.caption}
                                    </p>
                                </div>
                                <p className="font-mono text-3xl font-semibold tracking-[-0.04em] tabular-nums">
                                    {visitChart.total}
                                </p>
                            </div>
                            <VisitChart points={visitChart.points} />
                        </div>

                        <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                            <div className="mb-4">
                                <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                    Tamu paling sering berkunjung
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    10 tamu dengan kunjungan terbanyak{' '}
                                    {activePeriod.label.toLowerCase()}
                                </p>
                            </div>
                            {topVisitors.length === 0 ? (
                                <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                                    <UsersRound className="size-7" />
                                    Belum ada kunjungan pada periode ini.
                                </div>
                            ) : (
                                <TopVisitorsChart visitors={topVisitors} />
                            )}
                        </div>
                    </div>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                    <div className="flex items-center justify-between border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                        <div>
                            <h2 className="font-semibold">
                                Antrean per department
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Angka menunggu diperbarui langsung.
                            </p>
                        </div>
                        <Link
                            href={visits()}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                        >
                            <History className="size-4" />
                            Riwayat
                        </Link>
                    </div>

                    {departments.length === 0 ? (
                        <div className="flex min-h-48 flex-col items-center justify-center gap-2 p-8 text-center">
                            <Building2 className="size-8 text-muted-foreground" />
                            <p className="font-medium">Belum ada department.</p>
                            <p className="text-sm text-muted-foreground">
                                Tambahkan department lewat menu administrator.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-px bg-sidebar-border/70 sm:grid-cols-2 xl:grid-cols-3 dark:bg-sidebar-border">
                            {departments.map((department) => (
                                <div
                                    key={department.id}
                                    className="bg-card p-5"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                                {department.code}
                                            </p>
                                            <p className="mt-1 font-medium">
                                                {department.name}
                                            </p>
                                        </div>
                                        <span
                                            className={`rounded-full px-2 py-1 font-mono text-[9px] tracking-[0.14em] uppercase ${
                                                department.is_active
                                                    ? 'bg-[#f2c14e] text-[#0b2b2a]'
                                                    : 'bg-muted text-muted-foreground'
                                            }`}
                                        >
                                            {department.is_active
                                                ? 'Aktif'
                                                : 'Nonaktif'}
                                        </span>
                                    </div>
                                    <div className="mt-5 flex items-end gap-4">
                                        <div>
                                            <p className="font-mono text-4xl leading-none font-semibold tabular-nums">
                                                {department.waiting_count}
                                            </p>
                                            <p className="mt-1 text-[10px] tracking-wide text-muted-foreground uppercase">
                                                Menunggu
                                            </p>
                                        </div>
                                        <div className="pb-0.5 text-xs text-muted-foreground">
                                            <p>
                                                {department.serving_count}{' '}
                                                dilayani
                                            </p>
                                            <p>
                                                {department.today_count} hari
                                                ini
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
    ],
};
