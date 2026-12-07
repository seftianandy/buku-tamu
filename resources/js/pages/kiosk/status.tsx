import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Building2, Clock3, ScanFace } from 'lucide-react';
import { useEffect, useState } from 'react';
import { data as statusData } from '@/routes/kiosk/status';
import { kiosk } from '@/routes';
import type { Visit } from '@/types';

const statusConfig = {
    waiting: {
        label: 'Menunggu antrean',
        note: 'Nomor Anda sudah tercatat. Petugas akan memanggil sesuai urutan.',
        className: 'bg-[#f2c14e] text-[#0b2b2a]',
    },
    serving: {
        label: 'Sedang dilayani',
        note: 'Tamu sedang dilayani. Silakan menunggu arahan petugas.',
        className: 'bg-[#0b2b2a] text-[#f4f1e6]',
    },
    completed: {
        label: 'Kunjungan selesai',
        note: 'Terima kasih. Nomor antrean ini tidak berlaku lagi.',
        className: 'bg-[#2f6b54] text-[#f4f1e6]',
    },
    expired: {
        label: 'Nomor kedaluwarsa',
        note: 'Nomor antrean ini sudah tidak berlaku. Silakan check-in kembali.',
        className: 'bg-[#6b6b6b] text-[#f4f1e6]',
    },
} as const;

function formatTime(value: string | null): string {
    if (!value) {
        return '-';
    }

    return new Date(value).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function KioskStatus({
    visit: initialVisit,
    token,
}: {
    visit: Visit;
    token: string;
}) {
    const [visit, setVisit] = useState(initialVisit);
    const status = statusConfig[visit.status];

    useEffect(() => {
        const interval = window.setInterval(async () => {
            try {
                const response = await fetch(statusData.url({ token }), {
                    headers: { Accept: 'application/json' },
                });

                if (response.ok) {
                    setVisit((await response.json()) as Visit);
                }
            } catch {
                // Keep the last known status while the network recovers.
            }
        }, 5000);

        return () => window.clearInterval(interval);
    }, [token]);

    return (
        <>
            <Head title={`Antrean ${visit.queue_label}`} />

            <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#0b2b2a] text-[#f4f1e6]">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(242,193,78,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(242,193,78,0.05)_1px,transparent_1px)] bg-[size:48px_48px]" />

                <header className="relative z-10 flex items-center justify-between border-b border-[#f4f1e6]/15 px-6 py-5 md:px-10">
                    <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-full border border-[#f2c14e]/60 bg-[#f2c14e] text-[#0b2b2a]">
                            <ScanFace className="size-5" />
                        </span>
                        <div>
                            <p className="font-mono text-[11px] tracking-[0.32em] text-[#f2c14e] uppercase">
                                Buku Tamu
                            </p>
                            <p className="text-sm text-[#f4f1e6]/60">
                                Status kunjungan
                            </p>
                        </div>
                    </div>
                    <Link
                        href={kiosk()}
                        className="inline-flex items-center gap-2 rounded-full border border-[#f4f1e6]/20 px-4 py-2 font-mono text-[11px] tracking-[0.15em] uppercase transition hover:border-[#f2c14e] hover:text-[#f2c14e]"
                    >
                        <ArrowLeft className="size-4" />
                        Kiosk
                    </Link>
                </header>

                <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-10">
                    <p className="font-mono text-xs tracking-[0.28em] text-[#f2c14e] uppercase">
                        Nomor antrean Anda
                    </p>

                    <div className="relative mt-6 w-full rounded-[2rem] bg-[#f4f1e6] p-6 text-[#0b2b2a] shadow-[0_30px_80px_rgba(0,0,0,0.35)] md:p-10">
                        <div className="absolute top-1/2 -left-4 size-8 -translate-y-1/2 rounded-full bg-[#0b2b2a]" />
                        <div className="absolute top-1/2 -right-4 size-8 -translate-y-1/2 rounded-full bg-[#0b2b2a]" />

                        <div className="flex flex-col items-center border-b border-dashed border-[#0b2b2a]/25 pb-8 text-center">
                            <span
                                className={`rounded-full px-4 py-1.5 font-mono text-[10px] tracking-[0.2em] uppercase ${status.className}`}
                            >
                                {status.label}
                            </span>
                            <p className="mt-5 font-mono text-6xl leading-none font-semibold tracking-[-0.06em] md:text-8xl">
                                {visit.queue_label}
                            </p>
                            <p className="mt-4 max-w-md text-sm text-[#0b2b2a]/60">
                                {status.note}
                            </p>
                        </div>

                        <div className="grid gap-5 pt-6 sm:grid-cols-2">
                            <div>
                                <p className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                    Tamu
                                </p>
                                <p className="mt-1 text-lg font-semibold">
                                    {visit.visitor?.name ?? '-'}
                                </p>
                                <p className="text-sm text-[#0b2b2a]/55">
                                    {visit.visitor?.origin ?? '-'}
                                </p>
                            </div>
                            <div>
                                <p className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                    Department
                                </p>
                                <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
                                    <Building2 className="size-4" />
                                    {visit.department?.name ?? '-'}
                                </p>
                            </div>
                            <div>
                                <p className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                    Keperluan
                                </p>
                                <p className="mt-1 text-sm">{visit.purpose}</p>
                            </div>
                            <div>
                                <p className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                    Check-in
                                </p>
                                <p className="mt-1 flex items-center gap-2 text-sm">
                                    <Clock3 className="size-4" />
                                    {formatTime(visit.checked_in_at)}
                                </p>
                            </div>
                        </div>

                        <p className="mt-8 border-t border-dashed border-[#0b2b2a]/25 pt-4 text-center font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                            Halaman ini diperbarui otomatis setiap 5 detik
                        </p>
                    </div>

                    <p className="mt-6 text-center text-sm text-[#f4f1e6]/45">
                        Simpan halaman ini untuk memantau status kunjungan.
                    </p>
                </main>
            </div>
        </>
    );
}
