import { Head } from '@inertiajs/react';
import { useEchoPublic } from '@laravel/echo-react';
import { Megaphone, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { data as displayData } from '@/routes/display';
import type {
    DisplayAdvertisement,
    DisplayDepartment,
    DisplayPayload,
    VisitCalledPayload,
} from '@/types';

const REFRESH_INTERVAL_MS = 10_000;
const FLASH_DURATION_MS = 12_000;
const SPEAK_REPEAT = 2;

function useClock(): Date {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1_000);

        return () => window.clearInterval(timer);
    }, []);

    return now;
}

const DIGIT_WORDS = [
    'nol',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
];

/** Eja nomor antrean per karakter: "HRS-001" menjadi "H R S, nol nol satu". */
function spokenLabel(call: VisitCalledPayload): string {
    const match = call.queue_label.match(/^(.*?)-?(\d+)$/);
    const prefix = match ? match[1] : call.department.code;
    const digits = match
        ? match[2]
        : String(call.queue_number).padStart(3, '0');
    const letters = prefix
        .replace(/[^A-Za-z0-9]/g, '')
        .split('')
        .join(' ');
    const spokenDigits = digits
        .split('')
        .map((digit) => DIGIT_WORDS[Number(digit)])
        .join(' ');

    return `Nomor antrean ${letters}, ${spokenDigits}, silakan ke ${call.department.name}`;
}

function playChime(context: AudioContext | null): Promise<void> {
    if (!context) {
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        const start = context.currentTime;

        [880, 660].forEach((frequency, index) => {
            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start + index * 0.35);
            gain.gain.exponentialRampToValueAtTime(
                0.4,
                start + index * 0.35 + 0.03,
            );
            gain.gain.exponentialRampToValueAtTime(
                0.0001,
                start + index * 0.35 + 0.33,
            );
            oscillator.connect(gain).connect(context.destination);
            oscillator.start(start + index * 0.35);
            oscillator.stop(start + index * 0.35 + 0.35);
        });

        window.setTimeout(resolve, 750);
    });
}

function speak(text: string): Promise<void> {
    return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) {
            resolve();

            return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        const voice = window.speechSynthesis
            .getVoices()
            .find((candidate) => candidate.lang.toLowerCase().startsWith('id'));

        utterance.lang = 'id-ID';
        utterance.rate = 0.9;

        if (voice) {
            utterance.voice = voice;
        }

        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        window.speechSynthesis.speak(utterance);
    });
}

export default function DisplayIndex({
    initial,
    institution,
}: {
    initial: DisplayPayload;
    institution: string;
}) {
    const [payload, setPayload] = useState<DisplayPayload>(initial);
    const [audioEnabled, setAudioEnabled] = useState(false);
    const [flash, setFlash] = useState<Record<number, number>>({});
    const [speaking, setSpeaking] = useState<string | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const callQueueRef = useRef<VisitCalledPayload[]>([]);
    const speakingRef = useRef(false);
    const audioEnabledRef = useRef(false);
    const voiceEnabledRef = useRef(initial.voice_enabled);
    const now = useClock();

    const refresh = useCallback(async () => {
        try {
            const response = await fetch(displayData.url(), {
                headers: { Accept: 'application/json' },
            });

            if (response.ok) {
                setPayload((await response.json()) as DisplayPayload);
            }
        } catch {
            // Jaringan terputus: tampilkan data terakhir, coba lagi pada interval berikutnya.
        }
    }, []);

    const drainCalls = useCallback(async () => {
        if (speakingRef.current) {
            return;
        }

        speakingRef.current = true;

        while (callQueueRef.current.length > 0) {
            const call = callQueueRef.current.shift()!;

            setSpeaking(call.queue_label);

            if (audioEnabledRef.current && voiceEnabledRef.current) {
                await playChime(audioContextRef.current);

                for (
                    let index = 0;
                    index < SPEAK_REPEAT && voiceEnabledRef.current;
                    index++
                ) {
                    await speak(spokenLabel(call));
                }
            } else {
                await new Promise((resolve) =>
                    window.setTimeout(resolve, 4_000),
                );
            }
        }

        setSpeaking(null);
        speakingRef.current = false;
    }, []);

    const handleCalled = useCallback(
        (call: VisitCalledPayload) => {
            setFlash((current) => ({
                ...current,
                [call.department.id]: Date.now() + FLASH_DURATION_MS,
            }));
            callQueueRef.current.push(call);
            void refresh();
            void drainCalls();
        },
        [drainCalls, refresh],
    );

    useEchoPublic<VisitCalledPayload>('display', 'VisitCalled', handleCalled);
    useEchoPublic('display', 'QueueUpdated', () => void refresh());

    useEffect(() => {
        const timer = window.setInterval(
            () => void refresh(),
            REFRESH_INTERVAL_MS,
        );

        return () => window.clearInterval(timer);
    }, [refresh]);

    function enableAudio() {
        const AudioContextClass =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;

        audioContextRef.current = AudioContextClass
            ? new AudioContextClass()
            : null;
        void audioContextRef.current?.resume();
        window.speechSynthesis?.getVoices();
        window.speechSynthesis?.speak(new SpeechSynthesisUtterance(' '));
        audioEnabledRef.current = true;
        setAudioEnabled(true);
    }

    useEffect(() => {
        voiceEnabledRef.current = payload.voice_enabled;

        if (!payload.voice_enabled) {
            window.speechSynthesis?.cancel();
        }
    }, [payload.voice_enabled]);

    const departmentCount = payload.departments.length;
    const marqueeText = `Selamat datang di ${institution}. Silakan ambil nomor antrean di kiosk dan tunggu panggilan Anda pada layar ini. Terima kasih atas kunjungan Anda.`;

    return (
        <>
            <Head title="Layar antrean" />

            <div className="flex min-h-dvh w-full flex-col bg-forest-50 text-slate-900 lg:h-dvh lg:overflow-hidden">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-forest-200 bg-white/80 px-4 py-3 sm:px-8 sm:py-4">
                    <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                        <img
                            src="/logo.webp"
                            alt=""
                            className="size-10 shrink-0 rounded-xl object-contain sm:size-14"
                        />
                        <div className="min-w-0">
                            <p className="font-mono text-[10px] tracking-[0.3em] text-forest-600 uppercase sm:text-[11px]">
                                Ruang tunggu
                            </p>
                            <h1 className="truncate text-lg font-semibold tracking-[-0.02em] sm:text-2xl">
                                {institution}
                            </h1>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="font-mono text-2xl font-semibold tabular-nums sm:text-4xl">
                            {now.toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                            })}
                        </p>
                        <p className="text-xs text-slate-500 sm:text-sm">
                            {now.toLocaleDateString('id-ID', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </p>
                    </div>
                </header>

                <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 sm:gap-5 sm:p-5 lg:grid-cols-[65fr_35fr]">
                    <AdvertisementPanel
                        advertisements={payload.advertisements}
                        institution={institution}
                    />

                    <section className="flex min-h-0 flex-col gap-3 sm:gap-4 lg:overflow-y-auto">
                        {departmentCount === 0 && (
                            <div className="flex flex-1 items-center justify-center rounded-3xl border border-dashed border-forest-300 p-8 text-center text-slate-400">
                                Belum ada pos aktif
                            </div>
                        )}
                        {payload.departments.map((department) => (
                            <DepartmentCard
                                key={department.id}
                                department={department}
                                highlighted={
                                    (flash[department.id] ?? 0) > now.getTime()
                                }
                                compact={departmentCount > 2}
                            />
                        ))}
                    </section>
                </main>

                {speaking && (
                    <div className="flex shrink-0 items-center gap-3 bg-forest-700 px-4 py-2 text-white sm:px-8 sm:py-3">
                        <Megaphone className="size-5 shrink-0 sm:size-6" />
                        <p className="text-base font-semibold sm:text-xl">
                            Memanggil nomor {speaking}
                        </p>
                    </div>
                )}

                <footer
                    className="shrink-0 overflow-hidden border-t border-forest-200 bg-white py-2 sm:py-3"
                    aria-label="Pengumuman"
                >
                    <div
                        className="animate-marquee"
                        style={{
                            animationDuration: `${Math.max(20, Math.round(marqueeText.length * 0.35))}s`,
                        }}
                    >
                        {[0, 1].map((copy) => (
                            <span
                                key={copy}
                                aria-hidden={copy === 1}
                                className="px-12 text-base font-medium whitespace-nowrap text-forest-600 sm:text-xl"
                            >
                                {marqueeText}
                            </span>
                        ))}
                    </div>
                </footer>

                {!audioEnabled && payload.voice_enabled && (
                    <button
                        type="button"
                        onClick={enableAudio}
                        className="fixed right-3 bottom-16 flex items-center gap-2 rounded-full bg-forest-600 px-4 py-2.5 text-sm font-medium text-white shadow-xl sm:right-5 sm:bottom-20 sm:px-5 sm:py-3 sm:text-base"
                    >
                        <Volume2 className="size-5" />
                        Klik untuk mengaktifkan suara
                    </button>
                )}
            </div>
        </>
    );
}

function DepartmentCard({
    department,
    highlighted,
    compact,
}: {
    department: DisplayDepartment;
    highlighted: boolean;
    compact: boolean;
}) {
    const serving = department.current?.is_serving ?? false;

    return (
        <article
            className={`flex min-h-44 flex-1 flex-col overflow-hidden rounded-2xl border-2 transition-colors sm:rounded-3xl ${
                highlighted
                    ? 'animate-pulse border-forest-500 bg-forest-100'
                    : 'border-forest-200 bg-white shadow-[0_20px_60px_-40px_rgba(37,82,56,0.45)]'
            }`}
        >
            <div className="flex shrink-0 items-center justify-between gap-3 bg-forest-700 px-4 py-2 text-white sm:py-3">
                <div className="min-w-0">
                    <p className="font-mono text-[9px] tracking-[0.25em] uppercase sm:text-[10px]">
                        Pos
                    </p>
                    <h2
                        className={`truncate leading-tight font-semibold ${compact ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'}`}
                    >
                        {department.name}
                    </h2>
                </div>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10px] tracking-[0.15em] text-forest-50 uppercase sm:text-xs">
                    {department.waiting_count} menunggu
                </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-3 py-2 text-center sm:py-3">
                <p className="font-mono text-[10px] tracking-[0.25em] text-forest-600 uppercase sm:text-[11px]">
                    {serving ? 'Sedang dilayani' : 'Nomor terakhir'}
                </p>
                <p
                    className={`my-1 font-mono leading-none font-semibold tracking-[-0.04em] sm:my-2 ${
                        compact
                            ? 'text-5xl sm:text-6xl'
                            : 'text-6xl sm:text-7xl xl:text-8xl'
                    } ${serving ? 'text-forest-700' : 'text-slate-400'}`}
                >
                    {department.current?.queue_label ?? '---'}
                </p>
            </div>

            <div className="shrink-0 border-t border-forest-200 bg-forest-50/70 px-4 py-2 sm:py-2.5">
                <p className="mb-1.5 font-mono text-[10px] tracking-[0.2em] text-slate-600 uppercase sm:text-[11px]">
                    Antrean berikutnya
                </p>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                    {department.waiting.length === 0 && (
                        <span className="text-sm text-slate-600">
                            Tidak ada antrean
                        </span>
                    )}
                    {department.waiting.map((label) => (
                        <span
                            key={label}
                            className="rounded-lg bg-forest-100 px-2 py-0.5 font-mono text-xs sm:px-2.5 sm:py-1 sm:text-sm"
                        >
                            {label}
                        </span>
                    ))}
                </div>
            </div>
        </article>
    );
}

function AdvertisementPanel({
    advertisements,
    institution,
}: {
    advertisements: DisplayAdvertisement[];
    institution: string;
}) {
    const [index, setIndex] = useState(0);
    const count = advertisements.length;
    const current = count > 0 ? advertisements[index % count] : null;
    const next = useCallback(() => setIndex((value) => value + 1), []);

    useEffect(() => {
        if (!current || current.type === 'video' || count < 2) {
            return;
        }

        const timer = window.setTimeout(next, current.duration_seconds * 1_000);

        return () => window.clearTimeout(timer);
    }, [current, count, next]);

    return (
        <section className="relative aspect-video min-h-0 overflow-hidden rounded-2xl bg-black sm:rounded-3xl lg:aspect-auto">
            {!current && (
                <div className="flex h-full flex-col items-center justify-center gap-3 bg-forest-100 text-center text-forest-900">
                    <p className="font-mono text-sm tracking-[0.3em] text-forest-600 uppercase">
                        Selamat datang
                    </p>
                    <p className="px-4 text-3xl font-semibold tracking-[-0.03em] sm:text-5xl">
                        {institution}
                    </p>
                </div>
            )}
            {current?.type === 'image' && (
                <img
                    key={`${current.id}-${index}`}
                    src={current.url}
                    alt={current.title}
                    className="h-full w-full object-cover"
                />
            )}
            {current?.type === 'video' && (
                <video
                    key={`${current.id}-${index}`}
                    src={current.url}
                    className="h-full w-full object-cover"
                    autoPlay
                    muted
                    loop={count < 2}
                    playsInline
                    onEnded={next}
                    onError={next}
                />
            )}
        </section>
    );
}
