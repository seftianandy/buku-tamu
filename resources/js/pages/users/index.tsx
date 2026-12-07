import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Pencil,
    Plus,
    Search,
    Shield,
    Trash2,
    UserRound,
    X,
} from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { index as usersRoute } from '@/routes/users';
import { destroy, store, update } from '@/routes/users';
import type { Department } from '@/types';

type UserRecord = {
    id: number;
    name: string;
    email: string;
    role: 'admin' | 'staff';
    department_id: number | null;
    department?: Department | null;
    email_verified_at: string | null;
};

type Paginator = {
    data: UserRecord[];
    links: { url: string | null; label: string; active: boolean }[];
    from: number | null;
    to: number | null;
    total: number;
};

export default function UsersIndex({
    users,
    departments,
    roles,
    filters,
}: {
    users: Paginator;
    departments: Department[];
    roles: string[];
    filters: { search?: string };
}) {
    const { auth } = usePage().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [editing, setEditing] = useState<UserRecord | null>(null);
    const form = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        role: 'staff',
        department_id: '',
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
            form.patch(update.url({ user: editing.id }), options);
        } else {
            form.post(store.url(), options);
        }
    }

    function beginEdit(user: UserRecord) {
        setEditing(user);
        form.setData({
            name: user.name,
            email: user.email,
            password: '',
            password_confirmation: '',
            role: user.role,
            department_id: user.department_id ? String(user.department_id) : '',
        });
        form.clearErrors();
    }

    function cancelEdit() {
        setEditing(null);
        form.reset();
        form.clearErrors();
    }

    function removeUser(user: UserRecord) {
        if (
            !window.confirm(
                `Hapus user ${user.name}? Riwayat kunjungan tetap tersimpan.`,
            )
        ) {
            return;
        }

        router.delete(destroy.url({ user: user.id }), {
            preserveScroll: true,
        });
    }

    function searchUsers(event: React.FormEvent) {
        event.preventDefault();
        router.get(usersRoute().url, search ? { search } : {}, {
            preserveState: true,
            replace: true,
        });
    }

    return (
        <>
            <Head title="Pengguna" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Administrasi
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Pengguna
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Admin melihat semua department. Staff terikat pada satu
                        department.
                    </p>
                </section>

                <section className="grid gap-5 xl:grid-cols-[400px_1fr]">
                    <form
                        onSubmit={submit}
                        className="h-fit rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="font-semibold">
                                {editing ? 'Edit user' : 'User baru'}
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
                                />
                                <InputError message={form.errors.name} />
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
                            <div className="grid gap-1.5">
                                <Label htmlFor="role">Peran</Label>
                                <select
                                    id="role"
                                    value={form.data.role}
                                    onChange={(event) =>
                                        form.setData('role', event.target.value)
                                    }
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                >
                                    {roles.map((role) => (
                                        <option key={role} value={role}>
                                            {role === 'admin'
                                                ? 'Admin'
                                                : 'Staff'}
                                        </option>
                                    ))}
                                </select>
                                <InputError message={form.errors.role} />
                            </div>

                            {form.data.role === 'staff' && (
                                <div className="grid gap-1.5">
                                    <Label htmlFor="department_id">
                                        Department
                                    </Label>
                                    <select
                                        id="department_id"
                                        value={form.data.department_id}
                                        onChange={(event) =>
                                            form.setData(
                                                'department_id',
                                                event.target.value,
                                            )
                                        }
                                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                    >
                                        <option value="">
                                            Pilih department
                                        </option>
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
                                        message={form.errors.department_id}
                                    />
                                </div>
                            )}

                            <div className="grid gap-1.5">
                                <Label htmlFor="password">
                                    {editing
                                        ? 'Password baru (opsional)'
                                        : 'Password'}
                                </Label>
                                <Input
                                    id="password"
                                    type="password"
                                    value={form.data.password}
                                    onChange={(event) =>
                                        form.setData(
                                            'password',
                                            event.target.value,
                                        )
                                    }
                                />
                                <InputError message={form.errors.password} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="password_confirmation">
                                    Ulangi password
                                </Label>
                                <Input
                                    id="password_confirmation"
                                    type="password"
                                    value={form.data.password_confirmation}
                                    onChange={(event) =>
                                        form.setData(
                                            'password_confirmation',
                                            event.target.value,
                                        )
                                    }
                                />
                            </div>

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
                                {editing ? 'Simpan perubahan' : 'Tambah user'}
                            </Button>
                        </div>
                    </form>

                    <section className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="flex flex-col gap-3 border-b border-sidebar-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-sidebar-border">
                            <div>
                                <h2 className="font-semibold">Daftar user</h2>
                                <p className="text-xs text-muted-foreground">
                                    {users.total} akun.
                                </p>
                            </div>
                            <form
                                onSubmit={searchUsers}
                                className="relative w-full sm:w-64"
                            >
                                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                                <input
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder="Cari nama atau email"
                                    className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                />
                            </form>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left text-sm">
                                <thead className="border-b border-sidebar-border/70 bg-muted/40 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase dark:border-sidebar-border">
                                    <tr>
                                        <th className="px-4 py-3">Nama</th>
                                        <th className="px-4 py-3">Email</th>
                                        <th className="px-4 py-3">Peran</th>
                                        <th className="px-4 py-3">
                                            Department
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.data.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-4 py-16 text-center text-muted-foreground"
                                            >
                                                User tidak ditemukan.
                                            </td>
                                        </tr>
                                    )}
                                    {users.data.map((user) => (
                                        <tr
                                            key={user.id}
                                            className="border-b border-sidebar-border/50 last:border-0"
                                        >
                                            <td className="px-4 py-3">
                                                <span className="flex items-center gap-2 font-medium">
                                                    {user.role === 'admin' ? (
                                                        <Shield className="size-4 text-muted-foreground" />
                                                    ) : (
                                                        <UserRound className="size-4 text-muted-foreground" />
                                                    )}
                                                    {user.name}
                                                    {user.id ===
                                                        auth.user?.id && (
                                                        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[9px] uppercase">
                                                            Anda
                                                        </span>
                                                    )}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {user.email}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`rounded-full px-2.5 py-1 font-mono text-[9px] tracking-[0.12em] uppercase ${
                                                        user.role === 'admin'
                                                            ? 'bg-foreground text-background'
                                                            : 'bg-muted'
                                                    }`}
                                                >
                                                    {user.role === 'admin'
                                                        ? 'Admin'
                                                        : 'Staff'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {user.department?.name ??
                                                    'Semua department'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-end gap-1">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            beginEdit(user)
                                                        }
                                                        aria-label={`Edit ${user.name}`}
                                                    >
                                                        <Pencil className="size-4" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            removeUser(user)
                                                        }
                                                        disabled={
                                                            user.id ===
                                                            auth.user?.id
                                                        }
                                                        aria-label={`Hapus ${user.name}`}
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

                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                        {users.from ?? 0}–{users.to ?? 0} dari {users.total}
                    </p>
                    <div className="flex items-center gap-1">
                        {users.links.map((link, index) =>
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
                                    className="flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs text-muted-foreground/40"
                                    dangerouslySetInnerHTML={{
                                        __html: link.label,
                                    }}
                                />
                            ),
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

UsersIndex.layout = {
    breadcrumbs: [
        {
            title: 'Pengguna',
            href: usersRoute(),
        },
    ],
};
