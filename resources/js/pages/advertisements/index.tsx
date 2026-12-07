import { Head, router, useForm, usePage } from '@inertiajs/react';
import { ImageIcon, Pencil, Plus, Trash2, Video, X } from 'lucide-react';
import { useRef, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { destroy, index, store, update } from '@/routes/advertisements';
import type { DisplayAdvertisement } from '@/types';

type AdvertisementRecord = DisplayAdvertisement & {
    sort_order: number;
    is_active: boolean;
};

export default function AdvertisementsIndex({
    advertisements,
}: {
    advertisements: AdvertisementRecord[];
}) {
    const { errors } = usePage().props;
    const [editing, setEditing] = useState<AdvertisementRecord | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const form = useForm<{
        title: string;
        file: File | null;
        duration_seconds: number;
        sort_order: number;
        is_active: boolean;
    }>({
        title: '',
        file: null,
        duration_seconds: 10,
        sort_order: advertisements.length,
        is_active: true,
    });

    function resetForm() {
        form.reset();
        form.clearErrors();
        setEditing(null);

        if (fileInput.current) {
            fileInput.current.value = '';
        }
    }

    function submit(event: React.FormEvent) {
        event.preventDefault();

        if (editing) {
            form.transform(({ file, ...rest }) => {
                void file;

                return rest;
            });
            form.patch(update.url({ advertisement: editing.id }), {
                preserveScroll: true,
                onSuccess: resetForm,
            });

            return;
        }

        form.transform((data) => data);
        form.post(store.url(), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: resetForm,
        });
    }

    function beginEdit(advertisement: AdvertisementRecord) {
        setEditing(advertisement);
        form.setData({
            title: advertisement.title,
            file: null,
            duration_seconds: advertisement.duration_seconds,
            sort_order: advertisement.sort_order,
            is_active: advertisement.is_active,
        });
        form.clearErrors();
    }

    function remove(advertisement: AdvertisementRecord) {
        if (!window.confirm(`Hapus iklan "${advertisement.title}"?`)) {
            return;
        }

        router.delete(destroy.url({ advertisement: advertisement.id }), {
            preserveScroll: true,
        });
    }

    return (
        <>
            <Head title="Iklan layar" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Administrasi
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Iklan layar ruang tunggu
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Gambar dan video diputar bergantian di sisi kiri layar
                        antrean, urut berdasarkan nomor urut.
                    </p>
                </section>

                <section className="grid gap-5 xl:grid-cols-[380px_1fr]">
                    <form
                        onSubmit={submit}
                        className="h-fit rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="font-semibold">
                                {editing ? 'Edit iklan' : 'Iklan baru'}
                            </h2>
                            {editing && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className="text-muted-foreground hover:text-foreground"
                                    aria-label="Batal edit"
                                >
                                    <X className="size-4" />
                                </button>
                            )}
                        </div>

                        <div className="mt-4 grid gap-4">
                            <div className="grid gap-1.5">
                                <Label htmlFor="title">Judul</Label>
                                <Input
                                    id="title"
                                    value={form.data.title}
                                    onChange={(event) =>
                                        form.setData('title', event.target.value)
                                    }
                                />
                                <InputError message={form.errors.title} />
                            </div>

                            {!editing && (
                                <div className="grid gap-1.5">
                                    <Label htmlFor="file">
                                        File gambar atau video
                                    </Label>
                                    <Input
                                        id="file"
                                        ref={fileInput}
                                        type="file"
                                        accept="image/*,video/mp4,video/webm"
                                        onChange={(event) =>
                                            form.setData(
                                                'file',
                                                event.target.files?.[0] ?? null,
                                            )
                                        }
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        JPG, PNG, WEBP, GIF, MP4, WEBM. Maks 50
                                        MB.
                                    </p>
                                    <InputError message={form.errors.file} />
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="duration">
                                        Durasi gambar (detik)
                                    </Label>
                                    <Input
                                        id="duration"
                                        type="number"
                                        min={3}
                                        max={300}
                                        value={form.data.duration_seconds}
                                        onChange={(event) =>
                                            form.setData(
                                                'duration_seconds',
                                                Number(event.target.value),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={form.errors.duration_seconds}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sort">Urutan</Label>
                                    <Input
                                        id="sort"
                                        type="number"
                                        min={0}
                                        value={form.data.sort_order}
                                        onChange={(event) =>
                                            form.setData(
                                                'sort_order',
                                                Number(event.target.value),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={form.errors.sort_order}
                                    />
                                </div>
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
                                Tampilkan di layar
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
                                {editing ? 'Simpan perubahan' : 'Tambah iklan'}
                            </Button>
                        </div>

                        {errors.advertisement && (
                            <p className="mt-3 text-sm text-red-600">
                                {errors.advertisement}
                            </p>
                        )}
                    </form>

                    <section className="overflow-hidden rounded-2xl border border-sidebar-border/70 bg-card dark:border-sidebar-border">
                        <div className="border-b border-sidebar-border/70 px-5 py-4 dark:border-sidebar-border">
                            <h2 className="font-semibold">Daftar iklan</h2>
                        </div>
                        <div className="grid gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3">
                            {advertisements.length === 0 && (
                                <p className="col-span-full py-10 text-center text-sm text-muted-foreground">
                                    Belum ada iklan. Layar akan menampilkan
                                    sambutan bawaan.
                                </p>
                            )}
                            {advertisements.map((advertisement) => (
                                <article
                                    key={advertisement.id}
                                    className={`overflow-hidden rounded-xl border border-sidebar-border/70 ${advertisement.is_active ? '' : 'opacity-50'}`}
                                >
                                    <div className="flex aspect-video items-center justify-center bg-black">
                                        {advertisement.type === 'image' ? (
                                            <img
                                                src={advertisement.url}
                                                alt={advertisement.title}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <video
                                                src={advertisement.url}
                                                className="h-full w-full object-cover"
                                                muted
                                                preload="metadata"
                                            />
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 p-3">
                                        {advertisement.type === 'image' ? (
                                            <ImageIcon className="size-4 shrink-0 text-muted-foreground" />
                                        ) : (
                                            <Video className="size-4 shrink-0 text-muted-foreground" />
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium">
                                                {advertisement.title}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground">
                                                #{advertisement.sort_order} ·{' '}
                                                {advertisement.type === 'image'
                                                    ? `${advertisement.duration_seconds} dtk`
                                                    : 'sampai selesai'}
                                                {advertisement.is_active
                                                    ? ''
                                                    : ' · nonaktif'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                beginEdit(advertisement)
                                            }
                                            className="text-muted-foreground hover:text-foreground"
                                            aria-label={`Edit ${advertisement.title}`}
                                        >
                                            <Pencil className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => remove(advertisement)}
                                            className="text-muted-foreground hover:text-red-600"
                                            aria-label={`Hapus ${advertisement.title}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                </section>
            </div>
        </>
    );
}

AdvertisementsIndex.layout = {
    breadcrumbs: [
        {
            title: 'Iklan layar',
            href: index(),
        },
    ],
};
