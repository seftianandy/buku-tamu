import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Building2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { index as departmentsRoute } from '@/routes/departments';
import { destroy, store, update } from '@/routes/departments';

type DepartmentRecord = {
    id: number;
    name: string;
    code: string;
    is_active: boolean;
    users_count: number;
    visits_count: number;
};

export default function DepartmentsIndex({
    departments,
}: {
    departments: DepartmentRecord[];
}) {
    const { errors } = usePage().props;
    const [editing, setEditing] = useState<DepartmentRecord | null>(null);
    const form = useForm({
        name: '',
        code: '',
        is_active: true,
    });

    function submit(event: React.FormEvent) {
        event.preventDefault();

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setEditing(null);
            },
        };

        if (editing) {
            form.patch(update.url({ department: editing.id }), options);
        } else {
            form.post(store.url(), options);
        }
    }

    function beginEdit(department: DepartmentRecord) {
        setEditing(department);
        form.setData({
            name: department.name,
            code: department.code,
            is_active: department.is_active,
        });
        form.clearErrors();
    }

    function cancelEdit() {
        setEditing(null);
        form.reset();
        form.clearErrors();
    }

    function removeDepartment(department: DepartmentRecord) {
        if (
            !window.confirm(
                `Hapus department ${department.name}? Department dengan user atau riwayat tidak dapat dihapus.`,
            )
        ) {
            return;
        }

        router.delete(destroy.url({ department: department.id }), {
            preserveScroll: true,
        });
    }

    return (
        <>
            <Head title="Department" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Administrasi
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Department
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Antrean dipisah per department. Staff hanya melihat
                        department-nya sendiri.
                    </p>
                </section>

                <section className="grid gap-5 xl:grid-cols-[380px_1fr]">
                    <form
                        onSubmit={submit}
                        className="h-fit rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="font-semibold">
                                {editing
                                    ? 'Edit department'
                                    : 'Department baru'}
                            </h2>
                            {editing && (
                                <button
                                    type="button"
                                    onClick={cancelEdit}
                                    className="text-muted-foreground hover:text-foreground"
                                    aria-label="Batal edit"
                                >
                                    <X className="size-4" />
                                </button>
                            )}
                        </div>

                        <div className="mt-4 grid gap-4">
                            <div className="grid gap-1.5">
                                <Label htmlFor="name">Nama</Label>
                                <Input
                                    id="name"
                                    value={form.data.name}
                                    onChange={(event) =>
                                        form.setData('name', event.target.value)
                                    }
                                    placeholder="Contoh: Hubungan Masyarakat"
                                />
                                <InputError message={form.errors.name} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="code">Kode antrean</Label>
                                <Input
                                    id="code"
                                    value={form.data.code}
                                    onChange={(event) =>
                                        form.setData('code', event.target.value)
                                    }
                                    placeholder="HMR"
                                    maxLength={10}
                                    className="font-mono uppercase"
                                />
                                <p className="text-xs text-muted-foreground">
                                    Kode tampil di nomor antrean, misalnya
                                    HMR-001.
                                </p>
                                <InputError message={form.errors.code} />
                            </div>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={form.data.is_active}
                                    onChange={(event) =>
                                        form.setData(
                                            'is_active',
                                            event.target.checked,
                                        )
                                    }
                                    className="size-4"
                                />
                                Department aktif
                            </label>

                            <Button
                                type="submit"
                                disabled={form.processing}
                                className="rounded-xl"
                            >
                                {editing ? (
                                    <Pencil className="size-4" />
                                ) : (
                                    <Plus className="size-4" />
                                )}
                                {editing
                                    ? 'Simpan perubahan'
                                    : 'Tambah department'}
                            </Button>
                        </div>

                        {errors.department && (
                            <p className="mt-3 text-sm text-red-600">
                                {errors.department}
                            </p>
                        )}
                    </form>

                    <section className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <h2 className="font-semibold">Daftar department</h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-sm">
                                <thead className="border-b border-sidebar-border/70 bg-muted/40 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase dark:border-sidebar-border">
                                    <tr>
                                        <th className="px-4 py-3">Nama</th>
                                        <th className="px-4 py-3">Kode</th>
                                        <th className="px-4 py-3">User</th>
                                        <th className="px-4 py-3">Kunjungan</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {departments.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="px-4 py-16 text-center text-muted-foreground"
                                            >
                                                Belum ada department.
                                            </td>
                                        </tr>
                                    )}
                                    {departments.map((department) => (
                                        <tr
                                            key={department.id}
                                            className="border-b border-sidebar-border/50 last:border-0"
                                        >
                                            <td className="px-4 py-3 font-medium">
                                                <span className="flex items-center gap-2">
                                                    <Building2 className="size-4 text-muted-foreground" />
                                                    {department.name}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs">
                                                {department.code}
                                            </td>
                                            <td className="px-4 py-3">
                                                {department.users_count}
                                            </td>
                                            <td className="px-4 py-3">
                                                {department.visits_count}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`rounded-full px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] uppercase ${
                                                        department.is_active
                                                            ? 'bg-[#f2c14e] text-[#0b2b2a]'
                                                            : 'bg-muted text-muted-foreground'
                                                    }`}
                                                >
                                                    {department.is_active
                                                        ? 'Aktif'
                                                        : 'Nonaktif'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-end gap-1">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            beginEdit(
                                                                department,
                                                            )
                                                        }
                                                        aria-label={`Edit ${department.name}`}
                                                    >
                                                        <Pencil className="size-4" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            removeDepartment(
                                                                department,
                                                            )
                                                        }
                                                        aria-label={`Hapus ${department.name}`}
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </section>
            </div>
        </>
    );
}

DepartmentsIndex.layout = {
    breadcrumbs: [
        {
            title: 'Department',
            href: departmentsRoute(),
        },
    ],
};
