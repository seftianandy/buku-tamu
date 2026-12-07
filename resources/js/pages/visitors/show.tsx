import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarDays,
    MapPin,
    Phone,
    RotateCcw,
    ScanFace,
    Trash2,
    UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import InputError from '@/components/input-error';
import { index as visitorsRoute } from '@/routes/visitors';
import { checkIn, destroy, photo, resetFace, update } from '@/routes/visitors';
import type { Department, Visit, Visitor } from '@/types';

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

export default function VisitorShow({
    visitor,
    has_face,
    visits,
    yearly_counts,
    departments,
}: {
    visitor: Visitor;
    has_face: boolean;
    visits: Visit[];
    yearly_counts: Record<string, number>;
    departments: Department[];
}) {
    const form = useForm({
        name: visitor.name,
        phone: visitor.phone,
        origin: visitor.origin,
        address: visitor.address ?? '',
        email: visitor.email ?? '',
        notes: visitor.notes ?? '',
    });
    const manual = useForm({
        purpose: '',
        department_id: '',
    });
    const yearCounts = Object.entries(yearly_counts);

    function resetFaceData() {
        if (
            !window.confirm(
                'Reset data wajah tamu ini? Riwayat kunjungan tetap tersimpan.',
            )
        ) {
            return;
        }

        router.post(
            resetFace.url({ visitor: visitor.id }),
            {},
            { preserveScroll: true },
        );
    }

    function deleteVisitor() {
        if (
            !window.confirm(
                'Hapus tamu ini beserta seluruh riwayat kunjungannya? Tindakan ini tidak dapat dibatalkan.',
            )
        ) {
            return;
        }

        router.delete(destroy.url({ visitor: visitor.id }));
    }

    return (
        <>
            <Head title={visitor.name} />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <div className="flex items-center justify-between gap-3">
                    <Link
                        href={visitorsRoute()}
                        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
                    >
                        <ArrowLeft className="size-4" />
                        Data tamu
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="rounded-full"
                            onClick={resetFaceData}
                        >
                            <RotateCcw className="size-4" />
                            Reset wajah
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            className="rounded-full"
                            onClick={deleteVisitor}
                        >
                            <Trash2 className="size-4" />
                            Hapus tamu
                        </Button>
                    </div>
                </div>

                <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
                    <div className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                        <div className="flex gap-4">
                            <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted">
                                {visitor.photo_path ? (
                                    <img
                                        src={photo.url({ visitor: visitor.id })}
                                        alt={visitor.name}
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <UserRound className="size-8 text-muted-foreground" />
                                )}
                            </div>
                            <div className="min-w-0">
                                <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                    Tamu terdaftar
                                </p>
                                <h1 className="mt-1 truncate text-2xl font-semibold tracking-[-0.03em]">
                                    {visitor.name}
                                </h1>
                                <p className="truncate text-sm text-muted-foreground">
                                    {visitor.origin}
                                </p>
                                <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <ScanFace className="size-3.5" />
                                    {has_face
                                        ? 'Wajah terdaftar'
                                        : 'Data wajah belum ada'}
                                </p>
                            </div>
                        </div>

                        <dl className="mt-6 grid gap-3 border-t border-sidebar-border/70 pt-5 text-sm dark:border-sidebar-border">
                            <div className="flex items-center gap-2">
                                <Phone className="size-4 text-muted-foreground" />
                                <dt className="sr-only">Telepon</dt>
                                <dd>{visitor.phone}</dd>
                            </div>
                            <div className="flex items-center gap-2">
                                <MapPin className="size-4 text-muted-foreground" />
                                <dt className="sr-only">Alamat</dt>
                                <dd>
                                    {visitor.address || 'Alamat belum diisi'}
                                </dd>
                            </div>
                            <div className="flex items-center gap-2">
                                <CalendarDays className="size-4 text-muted-foreground" />
                                <dt className="sr-only">Kunjungan tahun ini</dt>
                                <dd>
                                    {visitor.visits_this_year_count ?? 0}{' '}
                                    kunjungan tahun ini
                                </dd>
                            </div>
                        </dl>

                        <div className="mt-6 border-t border-sidebar-border/70 pt-5 dark:border-sidebar-border">
                            <p className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                                Kunjungan per tahun
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {yearCounts.length === 0 && (
                                    <span className="text-sm text-muted-foreground">
                                        Belum ada riwayat.
                                    </span>
                                )}
                                {yearCounts.map(([year, count]) => (
                                    <span
                                        key={year}
                                        className="rounded-full bg-muted px-3 py-1 font-mono text-xs"
                                    >
                                        {year}: {count}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="grid gap-5">
                        <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                            <h2 className="font-semibold">Check-in manual</h2>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Dipakai jika tamu tidak dapat memindai wajah.
                            </p>
                            <form
                                className="mt-4 grid gap-3 sm:grid-cols-[1fr_200px_auto]"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    manual.post(
                                        checkIn.url({ visitor: visitor.id }),
                                        {
                                            preserveScroll: true,
                                            onSuccess: () => manual.reset(),
                                        },
                                    );
                                }}
                            >
                                <div>
                                    <Input
                                        value={manual.data.purpose}
                                        onChange={(event) =>
                                            manual.setData(
                                                'purpose',
                                                event.target.value,
                                            )
                                        }
                                        placeholder="Keperluan"
                                    />
                                    <InputError
                                        className="mt-1"
                                        message={manual.errors.purpose}
                                    />
                                </div>
                                <div>
                                    <select
                                        value={manual.data.department_id}
                                        onChange={(event) =>
                                            manual.setData(
                                                'department_id',
                                                event.target.value,
                                            )
                                        }
                                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                    >
                                        <option value="">Department</option>
                                        {departments.map((department) => (
                                            <option
                                                key={department.id}
                                                value={department.id}
                                            >
                                                {department.name}
                                            </option>
                                        ))}
                                    </select>
                                    <InputError
                                        className="mt-1"
                                        message={manual.errors.department_id}
                                    />
                                </div>
                                <Button
                                    type="submit"
                                    disabled={manual.processing}
                                    className="rounded-md"
                                >
                                    Check-in
                                </Button>
                            </form>
                            {(
                                manual.errors as Record<
                                    string,
                                    string | undefined
                                >
                            ).visitor && (
                                <p className="mt-2 text-sm text-red-600">
                                    {
                                        (
                                            manual.errors as Record<
                                                string,
                                                string | undefined
                                            >
                                        ).visitor
                                    }
                                </p>
                            )}
                        </section>

                        <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
                            <h2 className="font-semibold">Edit data tamu</h2>
                            <form
                                className="mt-4 grid gap-4 sm:grid-cols-2"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    form.patch(
                                        update.url({ visitor: visitor.id }),
                                        { preserveScroll: true },
                                    );
                                }}
                            >
                                <div className="grid gap-1.5">
                                    <Label htmlFor="name">Nama</Label>
                                    <Input
                                        id="name"
                                        value={form.data.name}
                                        onChange={(event) =>
                                            form.setData(
                                                'name',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.name} />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="phone">Telepon</Label>
                                    <Input
                                        id="phone"
                                        value={form.data.phone}
                                        onChange={(event) =>
                                            form.setData(
                                                'phone',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.phone} />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="origin">Instansi</Label>
                                    <Input
                                        id="origin"
                                        value={form.data.origin}
                                        onChange={(event) =>
                                            form.setData(
                                                'origin',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.origin} />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="email">Email</Label>
                                    <Input
                                        id="email"
                                        type="email"
                                        value={form.data.email}
                                        onChange={(event) =>
                                            form.setData(
                                                'email',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.email} />
                                </div>
                                <div className="grid gap-1.5 sm:col-span-2">
                                    <Label htmlFor="address">Alamat</Label>
                                    <Input
                                        id="address"
                                        value={form.data.address}
                                        onChange={(event) =>
                                            form.setData(
                                                'address',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError message={form.errors.address} />
                                </div>
                                <div className="grid gap-1.5 sm:col-span-2">
                                    <Label htmlFor="notes">Catatan</Label>
                                    <textarea
                                        id="notes"
                                        value={form.data.notes}
                                        onChange={(event) =>
                                            form.setData(
                                                'notes',
                                                event.target.value,
                                            )
                                        }
                                        className="min-h-20 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                    />
                                    <InputError message={form.errors.notes} />
                                </div>
                                <div className="sm:col-span-2">
                                    <Button
                                        type="submit"
                                        disabled={form.processing}
                                    >
                                        Simpan perubahan
                                    </Button>
                                </div>
                            </form>
                        </section>
                    </div>
                </section>

                <section className="rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                    <div className="border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                        <h2 className="font-semibold">Riwayat kunjungan</h2>
                        <p className="text-xs text-muted-foreground">
                            Semua kunjungan tersimpan, termasuk tahun lalu.
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                            <thead className="border-b border-sidebar-border/70 bg-muted/40 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase dark:border-sidebar-border">
                                <tr>
                                    <th className="px-4 py-3">Tanggal</th>
                                    <th className="px-4 py-3">Antrean</th>
                                    <th className="px-4 py-3">Keperluan</th>
                                    <th className="px-4 py-3">Department</th>
                                    <th className="px-4 py-3">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visits.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-4 py-12 text-center text-muted-foreground"
                                        >
                                            Belum ada kunjungan.
                                        </td>
                                    </tr>
                                )}
                                {visits.map((visit) => (
                                    <tr
                                        key={visit.id}
                                        className="border-b border-sidebar-border/50 last:border-0"
                                    >
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {formatDateTime(
                                                visit.checked_in_at,
                                            )}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                                            {visit.queue_label}
                                        </td>
                                        <td className="max-w-52 truncate px-4 py-3">
                                            {visit.purpose}
                                        </td>
                                        <td className="px-4 py-3">
                                            {visit.department?.name}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="rounded-full bg-muted px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] uppercase">
                                                {visit.status_label}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </>
    );
}

VisitorShow.layout = {
    breadcrumbs: [
        {
            title: 'Data tamu',
            href: visitorsRoute(),
        },
    ],
};
