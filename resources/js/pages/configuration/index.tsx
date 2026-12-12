import { Head, router, useForm } from '@inertiajs/react';
import { Copy, Eye, EyeOff, KeyRound, RefreshCw, Save } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    edit,
    kioskKey as regenerateKioskKey,
    printerToken as regeneratePrinterToken,
    update,
} from '@/routes/configuration';
import { disable as disableKioskKey } from '@/routes/configuration/kiosk-key';

type Props = {
    settings: {
        institution_name: string;
        ticket_return_seconds: number;
        kiosk_screensaver_seconds: number;
        face_threshold: number;
        voice_enabled: boolean;
    };
    printerToken: string;
    kioskKey: string;
    kioskPairUrl: string | null;
};

export default function ConfigurationIndex({
    settings,
    printerToken,
    kioskKey,
    kioskPairUrl,
}: Props) {
    const form = useForm(settings);

    function submit(event: React.FormEvent) {
        event.preventDefault();
        form.put(update.url(), { preserveScroll: true });
    }

    return (
        <>
            <Head title="Konfigurasi" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <section>
                    <p className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                        Administrasi
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
                        Konfigurasi
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                        Pengaturan aplikasi disimpan di database dan berlaku
                        langsung, tanpa mengubah file .env atau memulai ulang
                        server.
                    </p>
                </section>

                <div className="grid gap-5 xl:grid-cols-2">
                    <form
                        onSubmit={submit}
                        className="h-fit rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border"
                    >
                        <h2 className="font-semibold">Umum dan kiosk</h2>
                        <div className="mt-4 grid gap-4">
                            <div className="grid gap-1.5">
                                <Label htmlFor="institution_name">
                                    Nama instansi
                                </Label>
                                <Input
                                    id="institution_name"
                                    value={form.data.institution_name}
                                    onChange={(event) =>
                                        form.setData(
                                            'institution_name',
                                            event.target.value,
                                        )
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    Tampil di struk dan layar ruang tunggu.
                                </p>
                                <InputError
                                    message={form.errors.institution_name}
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="ticket_return_seconds">
                                    Jeda kembali ke layar awal (detik)
                                </Label>
                                <Input
                                    id="ticket_return_seconds"
                                    type="number"
                                    min={3}
                                    max={60}
                                    value={form.data.ticket_return_seconds}
                                    onChange={(event) =>
                                        form.setData(
                                            'ticket_return_seconds',
                                            Number(event.target.value),
                                        )
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    Lama tiket tampil setelah tamu memilih
                                    cetak.
                                </p>
                                <InputError
                                    message={form.errors.ticket_return_seconds}
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="kiosk_screensaver_seconds">
                                    Screensaver kiosk (detik)
                                </Label>
                                <Input
                                    id="kiosk_screensaver_seconds"
                                    type="number"
                                    min={10}
                                    max={3600}
                                    value={form.data.kiosk_screensaver_seconds}
                                    onChange={(event) =>
                                        form.setData(
                                            'kiosk_screensaver_seconds',
                                            Number(event.target.value),
                                        )
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    Kiosk menampilkan iklan layar penuh setelah
                                    tidak ada aktivitas selama waktu ini.
                                </p>
                                <InputError
                                    message={
                                        form.errors.kiosk_screensaver_seconds
                                    }
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="voice_enabled"
                                        checked={form.data.voice_enabled}
                                        onCheckedChange={(checked) =>
                                            form.setData(
                                                'voice_enabled',
                                                checked === true,
                                            )
                                        }
                                    />
                                    <Label htmlFor="voice_enabled">
                                        Suara panggilan antrean
                                    </Label>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Jika dimatikan, layar display tetap
                                    menampilkan nomor yang dipanggil tetapi
                                    tanpa suara. Berlaku dalam sekitar 10 detik
                                    di layar yang sedang terbuka.
                                </p>
                                <InputError
                                    message={form.errors.voice_enabled}
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="face_threshold">
                                    Ambang kecocokan wajah
                                </Label>
                                <Input
                                    id="face_threshold"
                                    type="number"
                                    step="0.01"
                                    min={0.3}
                                    max={0.7}
                                    value={form.data.face_threshold}
                                    onChange={(event) =>
                                        form.setData(
                                            'face_threshold',
                                            Number(event.target.value),
                                        )
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    0,3 – 0,7. Makin kecil makin ketat (lebih
                                    sedikit salah kenal, lebih sering gagal
                                    mengenali). Bawaan 0,5.
                                </p>
                                <InputError
                                    message={form.errors.face_threshold}
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={form.processing}
                                className="rounded-xl"
                            >
                                <Save className="size-4" />
                                Simpan konfigurasi
                            </Button>
                        </div>
                    </form>

                    <div className="grid h-fit gap-5">
                        <SecretCard
                            title="Token printer"
                            description="Dipakai agent printer untuk mengambil antrean cetak. Setelah dibuat ulang, unduh dan pasang ulang printer agent."
                            value={printerToken}
                            emptyText="Belum dibuat."
                            generateLabel={
                                printerToken ? 'Buat token baru' : 'Buat token'
                            }
                            confirmText={
                                printerToken
                                    ? 'Token lama akan berhenti berlaku dan printer agent harus dipasang ulang. Lanjutkan?'
                                    : null
                            }
                            onGenerate={() =>
                                router.post(
                                    regeneratePrinterToken.url(),
                                    {},
                                    { preserveScroll: true },
                                )
                            }
                        />

                        <SecretCard
                            title="Kunci kiosk (opsional)"
                            description="Jika diaktifkan, hanya perangkat yang dipasangkan lewat tautan di bawah yang dapat memakai kiosk. Biarkan nonaktif bila kiosk berada di jaringan tertutup."
                            value={kioskKey}
                            emptyText="Nonaktif — kiosk terbuka."
                            generateLabel={
                                kioskKey ? 'Buat kunci baru' : 'Aktifkan kunci'
                            }
                            confirmText={
                                kioskKey
                                    ? 'Semua perangkat kiosk harus dipasangkan ulang. Lanjutkan?'
                                    : null
                            }
                            onGenerate={() =>
                                router.post(
                                    regenerateKioskKey.url(),
                                    {},
                                    { preserveScroll: true },
                                )
                            }
                            onDisable={
                                kioskKey
                                    ? () =>
                                          router.delete(disableKioskKey.url(), {
                                              preserveScroll: true,
                                          })
                                    : undefined
                            }
                            extra={
                                kioskPairUrl && (
                                    <div className="grid gap-1.5">
                                        <Label>
                                            Tautan pairing perangkat kiosk
                                        </Label>
                                        <p className="text-xs text-muted-foreground">
                                            Buka tautan ini sekali di browser
                                            kiosk, lalu gunakan /kiosk seperti
                                            biasa.
                                        </p>
                                        <div className="flex gap-2">
                                            <Input
                                                readOnly
                                                value={kioskPairUrl}
                                                className="font-mono text-xs"
                                            />
                                            <CopyButton value={kioskPairUrl} />
                                        </div>
                                    </div>
                                )
                            }
                        />
                    </div>
                </div>
            </div>
        </>
    );
}

function CopyButton({ value }: { value: string }) {
    return (
        <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Salin"
            onClick={() => {
                void navigator.clipboard
                    .writeText(value)
                    .then(() => toast.success('Disalin.'));
            }}
        >
            <Copy className="size-4" />
        </Button>
    );
}

function SecretCard({
    title,
    description,
    value,
    emptyText,
    generateLabel,
    confirmText,
    onGenerate,
    onDisable,
    extra,
}: {
    title: string;
    description: string;
    value: string;
    emptyText: string;
    generateLabel: string;
    confirmText: string | null;
    onGenerate: () => void;
    onDisable?: () => void;
    extra?: React.ReactNode;
}) {
    const [visible, setVisible] = useState(false);

    function generate() {
        if (confirmText && !window.confirm(confirmText)) {
            return;
        }

        onGenerate();
    }

    return (
        <section className="rounded-2xl border border-sidebar-border/70 bg-card p-5 dark:border-sidebar-border">
            <h2 className="flex items-center gap-2 font-semibold">
                <KeyRound className="size-4" />
                {title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>

            <div className="mt-4 grid gap-4">
                {value ? (
                    <div className="flex gap-2">
                        <Input
                            readOnly
                            type={visible ? 'text' : 'password'}
                            value={value}
                            className="font-mono text-xs"
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label={visible ? 'Sembunyikan' : 'Tampilkan'}
                            onClick={() => setVisible((current) => !current)}
                        >
                            {visible ? (
                                <EyeOff className="size-4" />
                            ) : (
                                <Eye className="size-4" />
                            )}
                        </Button>
                        <CopyButton value={value} />
                    </div>
                ) : (
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                        {emptyText}
                    </p>
                )}

                {extra}

                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        onClick={generate}
                    >
                        <RefreshCw className="size-4" />
                        {generateLabel}
                    </Button>
                    {onDisable && (
                        <Button
                            type="button"
                            variant="ghost"
                            className="rounded-xl text-red-600"
                            onClick={onDisable}
                        >
                            Nonaktifkan
                        </Button>
                    )}
                </div>
            </div>
        </section>
    );
}

ConfigurationIndex.layout = {
    breadcrumbs: [
        {
            title: 'Konfigurasi',
            href: edit(),
        },
    ],
};
