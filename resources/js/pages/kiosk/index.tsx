import { Head, router } from '@inertiajs/react';
import * as faceapi from '@vladmandic/face-api';
import {
    ArrowLeft,
    Camera,
    Check,
    LoaderCircle,
    Printer,
    ScanFace,
    ShieldCheck,
    UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { csrfHeaders } from '@/lib/csrf';
import { evaluateFaceGuide } from '@/lib/face-guide';
import {
    averageDescriptors,
    CAPTURE_INPUT_SIZE,
    faceBrightness,
    GUIDE_INPUT_SIZE,
    MIN_CAPTURE_SCORE,
    MIN_FACE_BRIGHTNESS,
    warmUpFaceModels,
} from '@/lib/face-scan';
import {
    checkIn,
    print as printTicket,
    recognize,
    register as registerVisitor,
} from '@/routes/kiosk';
import { connectCameraStream } from '@/lib/camera-stream';
import type { Department, Visit, VisitorSummary } from '@/types';

type Step = 'welcome' | 'camera' | 'register' | 'checkin' | 'active' | 'ticket';

type TicketState = {
    visit: Visit;
    token: string;
    print: 'idle' | 'printing' | 'queued' | 'declined' | 'error';
    error?: string;
};

const TICKET_IDLE_TIMEOUT_MS = 30_000;

type MatchedVisitor = VisitorSummary & {
    activeVisit?: Visit | null;
    statusUrl?: string | null;
};

type RecognizeResponse = {
    matched: boolean;
    visitor?: VisitorSummary;
    active_visit?: Visit | null;
    status_url?: string | null;
    message?: string;
};

type RegistrationForm = {
    name: string;
    phone: string;
    origin: string;
    address: string;
    email: string;
    notes: string;
    purpose: string;
    department_id: string;
    consent: boolean;
};

const emptyRegistration: RegistrationForm = {
    name: '',
    phone: '',
    origin: '',
    address: '',
    email: '',
    notes: '',
    purpose: '',
    department_id: '',
    consent: false,
};

const FACE_HOLD_DURATION_MS = 1_500;
const FACE_POSITION_CHECK_INTERVAL_MS = 200;
const CAMERA_IDLE_TIMEOUT_MS = 45_000;
const RECOGNIZE_FRAMES = 3;
const RECOGNIZE_FRAME_GAP_MS = 120;

/** Beri browser kesempatan menggambar overlay loading sebelum pekerjaan berat dimulai. */
function nextPaint(): Promise<void> {
    return new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
}

function wait(ms: number) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function errorMessage(data: unknown, fallback: string): string {
    if (!data || typeof data !== 'object') {
        return fallback;
    }

    const body = data as {
        message?: string;
        errors?: Record<string, string[]>;
    };
    const firstError = body.errors
        ? Object.values(body.errors).flat()[0]
        : undefined;

    return firstError ?? body.message ?? fallback;
}

function cameraErrorMessage(error: unknown): string {
    const name = error instanceof Error ? error.name : '';

    switch (name) {
        case 'NotAllowedError':
        case 'SecurityError':
            return 'Izin kamera diblokir. Klik ikon kamera di address bar, pilih Izinkan, lalu coba lagi.';
        case 'NotFoundError':
        case 'DevicesNotFoundError':
            return 'Kamera tidak ditemukan. Hubungkan kamera lalu coba lagi.';
        case 'NotReadableError':
        case 'TrackStartError':
            return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
        case 'OverconstrainedError':
            return 'Kamera tidak mendukung pengaturan yang diminta.';
        default:
            return error instanceof Error
                ? error.message
                : 'Kamera tidak dapat diakses.';
    }
}

const faceTf = faceapi.tf as unknown as {
    setBackend(name: string): Promise<boolean>;
    getBackend(): string;
    ready(): Promise<void>;
};

async function loadFaceModels(): Promise<void> {
    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri('/models/face-api'),
        faceapi.nets.faceLandmark68Net.loadFromUri('/models/face-api'),
        faceapi.nets.faceRecognitionNet.loadFromUri('/models/face-api'),
    ]);
}

async function initializeFaceRecognition(): Promise<void> {
    let usingWebGl = false;

    try {
        await faceTf.setBackend('webgl');
        await faceTf.ready();
        usingWebGl = faceTf.getBackend() === 'webgl';
    } catch {
        // WebGL is unavailable or blocked; CPU is the fallback below.
    }

    if (!usingWebGl) {
        await faceTf.setBackend('cpu');
        await faceTf.ready();
    }

    try {
        await loadFaceModels();
    } catch (error) {
        if (!usingWebGl) {
            throw error;
        }

        await faceTf.setBackend('cpu');
        await faceTf.ready();
        await loadFaceModels();
    }

    await warmUpFaceModels();
}

export default function KioskIndex({
    departments,
    ticketReturnSeconds,
    paired,
}: {
    departments: Department[];
    ticketReturnSeconds: number;
    paired: boolean;
}) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const faceHoldStartedAtRef = useRef<number | null>(null);
    const autoScanTriggeredRef = useRef(false);

    const [step, setStep] = useState<Step>('welcome');
    const [modelsReady, setModelsReady] = useState(false);
    const [cameraReady, setCameraReady] = useState(false);
    const [busy, setBusy] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [modelError, setModelError] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [message, setMessage] = useState('Kamera siap digunakan.');
    const [matched, setMatched] = useState<MatchedVisitor | null>(null);
    const [registration, setRegistration] =
        useState<RegistrationForm>(emptyRegistration);
    const [checkInPurpose, setCheckInPurpose] = useState('');
    const [checkInDepartment, setCheckInDepartment] = useState('');
    const [ticket, setTicket] = useState<TicketState | null>(null);
    const [holdProgress, setHoldProgress] = useState(0);

    const stopCamera = useCallback(() => {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }

        setCameraReady(false);
    }, []);

    useEffect(() => {
        let cancelled = false;

        initializeFaceRecognition()
            .then(() => {
                if (!cancelled) {
                    setModelsReady(true);
                    setModelError(null);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setModelError(
                        'Pengenalan wajah gagal dimuat. Kamera tetap bisa dinyalakan, tetapi pemindaian belum tersedia. Muat ulang halaman untuk mencoba lagi.',
                    );
                }
            });

        return () => {
            cancelled = true;
            stopCamera();
        };
    }, [stopCamera]);

    useEffect(() => {
        const video = videoRef.current;
        const stream = streamRef.current;

        if (!video || !stream) {
            return;
        }

        let cancelled = false;

        connectCameraStream(video, stream)
            .then(() => {
                if (!cancelled) {
                    setCameraReady(true);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setCameraError(cameraErrorMessage(error));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [step]);

    useEffect(() => {
        if (
            step !== 'camera' ||
            !cameraReady ||
            !modelsReady ||
            busy ||
            autoScanTriggeredRef.current
        ) {
            return;
        }

        let cancelled = false;
        let timer: number | undefined;
        let lastFaceSeenAt = Date.now();

        const checkFacePosition = async () => {
            const video = videoRef.current;

            if (video && video.readyState >= 2 && !document.hidden) {
                const detections = await faceapi.detectAllFaces(
                    video,
                    new faceapi.TinyFaceDetectorOptions({
                        inputSize: GUIDE_INPUT_SIZE,
                        scoreThreshold: 0.5,
                    }),
                );

                if (cancelled || autoScanTriggeredRef.current) {
                    return;
                }

                const now = Date.now();
                const feedback = evaluateFaceGuide(
                    detections.map((detection) => detection.box),
                    { width: video.videoWidth, height: video.videoHeight },
                );

                if (detections.length > 0) {
                    lastFaceSeenAt = now;
                }

                if (!feedback.ok) {
                    faceHoldStartedAtRef.current = null;
                    setHoldProgress(0);
                    setMessage(feedback.hint);

                    if (now - lastFaceSeenAt > CAMERA_IDLE_TIMEOUT_MS) {
                        reset();

                        return;
                    }
                } else {
                    const startedAt = faceHoldStartedAtRef.current ?? now;
                    faceHoldStartedAtRef.current = startedAt;
                    const elapsed = now - startedAt;

                    setHoldProgress(
                        Math.min(1, elapsed / FACE_HOLD_DURATION_MS),
                    );

                    if (elapsed < FACE_HOLD_DURATION_MS) {
                        setMessage(
                            'Wajah terdeteksi. Tahan posisi sebentar...',
                        );
                    } else {
                        autoScanTriggeredRef.current = true;
                        setMessage('Memindai wajah...');
                        void scanFace();

                        return;
                    }
                }
            }

            if (!cancelled) {
                // Dijadwalkan setelah inferensi selesai, sehingga tidak pernah menumpuk di perangkat lambat.
                timer = window.setTimeout(
                    () => void checkFacePosition(),
                    FACE_POSITION_CHECK_INTERVAL_MS,
                );
            }
        };

        void checkFacePosition();

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busy, cameraReady, modelsReady, step]);

    async function startCamera() {
        setCameraError(null);
        setBusy(true);

        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error(
                    'Kamera memerlukan koneksi aman (HTTPS atau localhost).',
                );
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'user',
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                },
                audio: false,
            });

            streamRef.current = stream;
            faceHoldStartedAtRef.current = null;
            autoScanTriggeredRef.current = false;
            setStep('camera');
            setMessage('Posisikan wajah di dalam bingkai, lalu pindai.');
        } catch (error) {
            setCameraError(cameraErrorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    async function captureDescriptor(frames = 1): Promise<number[]> {
        const samples: Float32Array[] = [];
        let lastError = 'Wajah tidak terdeteksi. Hadapkan wajah ke kamera.';

        for (
            let attempt = 0;
            attempt < frames * 2 && samples.length < frames;
            attempt++
        ) {
            const video = videoRef.current;

            if (!video || video.readyState < 2) {
                throw new Error('Kamera belum siap. Tunggu sebentar.');
            }

            const detections = await faceapi
                .detectAllFaces(
                    video,
                    new faceapi.TinyFaceDetectorOptions({
                        inputSize: CAPTURE_INPUT_SIZE,
                        scoreThreshold: 0.5,
                    }),
                )
                .withFaceLandmarks()
                .withFaceDescriptors();

            if (detections.length === 0) {
                lastError = 'Wajah tidak terdeteksi. Hadapkan wajah ke kamera.';
            } else if (detections.length > 1) {
                lastError = 'Pastikan hanya satu wajah di depan kamera.';
            } else if (detections[0].detection.score < MIN_CAPTURE_SCORE) {
                lastError = 'Wajah kurang jelas. Hadap lurus ke kamera.';
            } else if (
                faceBrightness(video, detections[0].detection.box) <
                MIN_FACE_BRIGHTNESS
            ) {
                lastError =
                    'Pencahayaan kurang terang. Pindah ke tempat yang lebih terang.';
            } else {
                samples.push(detections[0].descriptor);

                if (samples.length < frames) {
                    await wait(RECOGNIZE_FRAME_GAP_MS);
                }

                continue;
            }

            await wait(RECOGNIZE_FRAME_GAP_MS);
        }

        if (samples.length === 0) {
            throw new Error(lastError);
        }

        return samples.length === 1
            ? Array.from(samples[0])
            : averageDescriptors(samples);
    }

    async function capturePhoto(): Promise<Blob> {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (!video || !canvas) {
            throw new Error('Kamera belum siap.');
        }

        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        canvas
            .getContext('2d')
            ?.drawImage(video, 0, 0, canvas.width, canvas.height);

        return new Promise((resolve, reject) => {
            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        resolve(blob);
                    } else {
                        reject(new Error('Foto wajah gagal diambil.'));
                    }
                },
                'image/jpeg',
                0.85,
            );
        });
    }

    async function scanFace() {
        setBusy(true);
        setFormError(null);
        setMessage('Memindai wajah...');

        try {
            const descriptor = await captureDescriptor(RECOGNIZE_FRAMES);
            const response = await fetch(recognize.url(), {
                method: 'POST',
                headers: {
                    ...csrfHeaders(),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ descriptor }),
            });
            const data = (await response.json()) as RecognizeResponse;

            if (!response.ok) {
                throw new Error(errorMessage(data, 'Wajah gagal dipindai.'));
            }

            if (data.matched && data.visitor) {
                setMatched({
                    ...data.visitor,
                    activeVisit: data.active_visit ?? null,
                    statusUrl: data.status_url ?? null,
                });

                if (data.active_visit) {
                    setStep('active');
                    setMessage('Tamu masih memiliki kunjungan aktif.');
                } else {
                    setStep('checkin');
                    setCheckInPurpose('');
                    setCheckInDepartment('');
                    setMessage('Wajah dikenali. Lengkapi keperluan kunjungan.');
                }
            } else {
                setStep('register');
                setMessage(
                    'Wajah belum terdaftar. Isi data untuk kunjungan pertama.',
                );
            }
        } catch (error) {
            faceHoldStartedAtRef.current = null;
            autoScanTriggeredRef.current = false;
            setFormError(
                error instanceof Error
                    ? error.message
                    : 'Wajah gagal dipindai.',
            );
        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        if (step !== 'ticket' || !ticket) {
            return;
        }

        const waitingForChoice =
            ticket.print === 'idle' ||
            ticket.print === 'printing' ||
            ticket.print === 'error';
        const delay = waitingForChoice
            ? TICKET_IDLE_TIMEOUT_MS
            : ticket.print === 'declined'
              ? 1_500
              : ticketReturnSeconds * 1_000;
        const timer = window.setTimeout(reset, delay);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, ticket?.print, ticketReturnSeconds]);

    async function submitCheckIn() {
        setBusy(true);
        setFormError(null);
        setMessage('Memproses check-in...');
        await nextPaint();

        try {
            const response = await fetch(checkIn.url(), {
                method: 'POST',
                headers: {
                    ...csrfHeaders(),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    purpose: checkInPurpose,
                    department_id: checkInDepartment,
                }),
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(errorMessage(data, 'Check-in gagal.'));
            }

            stopCamera();
            showTicket(data.visit, data.public_token);
        } catch (error) {
            setFormError(
                error instanceof Error ? error.message : 'Check-in gagal.',
            );
        } finally {
            setBusy(false);
        }
    }

    async function submitRegistration() {
        if (!registration.consent) {
            setFormError('Persetujuan penyimpanan data wajib dicentang.');
            return;
        }

        setBusy(true);
        setFormError(null);
        setMessage('Menyiapkan pemindaian wajah...');
        await nextPaint();

        try {
            const descriptors: number[][] = [];

            for (let sample = 0; sample < 3; sample++) {
                if (sample > 0) {
                    await wait(450);
                }

                setMessage(`Mengambil sampel wajah ${sample + 1} dari 3...`);
                descriptors.push(await captureDescriptor(1));
            }

            setMessage('Menyimpan foto dan data tamu...');
            await nextPaint();
            const photo = await capturePhoto();
            const body = new FormData();

            Object.entries(registration).forEach(([key, value]) => {
                body.append(
                    key,
                    key === 'consent'
                        ? registration.consent
                            ? '1'
                            : ''
                        : String(value),
                );
            });
            body.append('face_descriptors', JSON.stringify(descriptors));
            body.append('photo', photo, 'wajah.jpg');

            const response = await fetch(registerVisitor.url(), {
                method: 'POST',
                headers: csrfHeaders(),
                body,
            });
            const data = await response.json();

            if (response.status === 409 && data.matched) {
                setMatched({
                    id: 0,
                    name: data.matched.name,
                    origin: data.matched.origin,
                    visits_this_year: undefined,
                });
                setCheckInPurpose(registration.purpose);
                setCheckInDepartment(registration.department_id);
                setStep('checkin');
                setMessage('Wajah sudah terdaftar. Lanjutkan check-in.');
                return;
            }

            if (!response.ok) {
                throw new Error(errorMessage(data, 'Pendaftaran gagal.'));
            }

            stopCamera();
            showTicket(data.visit, data.public_token);
        } catch (error) {
            setFormError(
                error instanceof Error ? error.message : 'Pendaftaran gagal.',
            );
        } finally {
            setBusy(false);
        }
    }

    function showTicket(visit: Visit, token: string) {
        setTicket({ visit, token, print: 'idle' });
        setStep('ticket');
    }

    async function requestPrint() {
        if (!ticket) {
            return;
        }

        setTicket({ ...ticket, print: 'printing' });

        try {
            const response = await fetch(
                printTicket.url({ token: ticket.token }),
                {
                    method: 'POST',
                    headers: {
                        ...csrfHeaders(),
                        Accept: 'application/json',
                    },
                },
            );

            if (!response.ok) {
                const data = await response.json().catch(() => null);

                throw new Error(errorMessage(data, 'Struk gagal dikirim.'));
            }

            setTicket({ ...ticket, print: 'queued' });
        } catch (error) {
            setTicket({
                ...ticket,
                print: 'error',
                error:
                    error instanceof Error
                        ? error.message
                        : 'Struk gagal dikirim.',
            });
        }
    }

    function reset() {
        setTicket(null);
        setHoldProgress(0);
        stopCamera();
        faceHoldStartedAtRef.current = null;
        autoScanTriggeredRef.current = false;
        setStep('welcome');
        setMatched(null);
        setRegistration(emptyRegistration);
        setCheckInPurpose('');
        setCheckInDepartment('');
        setFormError(null);
        setCameraError(null);
        setMessage('Kamera siap digunakan.');
    }

    function updateRegistration<K extends keyof RegistrationForm>(
        key: K,
        value: RegistrationForm[K],
    ) {
        setRegistration((current) => ({ ...current, [key]: value }));
    }

    if (!paired) {
        return (
            <>
                <Head title="Kiosk belum dipasangkan" />
                <div className="flex min-h-screen items-center justify-center bg-[#071c1b] p-8 text-center text-[#f4f1e6]">
                    <div className="max-w-md">
                        <p className="font-mono text-xs tracking-[0.3em] text-[#f2c14e] uppercase">
                            Kiosk terkunci
                        </p>
                        <h1 className="mt-3 text-3xl font-semibold">
                            Perangkat ini belum dipasangkan
                        </h1>
                        <p className="mt-3 text-sm text-[#f4f1e6]/70">
                            Minta admin membuka tautan pairing dari halaman
                            Konfigurasi di perangkat ini.
                        </p>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <Head title="Buku Tamu" />

            <div className="relative min-h-dvh overflow-hidden bg-[#0b2b2a] text-[#f4f1e6]">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(242,193,78,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(242,193,78,0.05)_1px,transparent_1px)] bg-[size:48px_48px]" />
                <div className="pointer-events-none absolute -top-32 -right-24 size-96 rounded-full bg-[#f2c14e]/10 blur-3xl" />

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
                                Layanan tamu mandiri
                            </p>
                        </div>
                    </div>
                    <a
                        href="/login"
                        className="font-mono text-[11px] tracking-[0.18em] text-[#f4f1e6]/45 uppercase transition hover:text-[#f2c14e]"
                    >
                        Petugas
                    </a>
                </header>

                <main className="relative z-10 mx-auto grid min-h-[calc(100dvh-81px)] max-w-[1500px] items-center gap-8 px-6 py-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
                    <section className="flex flex-col gap-6">
                        <div>
                            <p className="font-mono text-xs tracking-[0.28em] text-[#f2c14e] uppercase">
                                Selamat datang
                            </p>
                            <h1 className="mt-4 max-w-xl text-5xl leading-[0.95] font-semibold tracking-[-0.04em] text-balance md:text-7xl">
                                Satu pindai,
                                <br />
                                antrean siap.
                            </h1>
                            <p className="mt-6 max-w-md text-base leading-relaxed text-[#f4f1e6]/65">
                                Daftarkan wajah sekali, lalu check-in kunjungan
                                berikutnya cukup dengan satu pindai. Nomor
                                antrean langsung terbit.
                            </p>
                        </div>

                        <div className="grid max-w-md grid-cols-3 gap-3 font-mono text-[10px] tracking-[0.16em] uppercase">
                            {[
                                ['01', 'Pindai wajah'],
                                ['02', 'Isi keperluan'],
                                ['03', 'Simpan nomor'],
                            ].map(([number, label]) => (
                                <div
                                    key={number}
                                    className="border-t border-[#f4f1e6]/20 pt-3"
                                >
                                    <span className="text-[#f2c14e]">
                                        {number}
                                    </span>
                                    <p className="mt-1 text-[#f4f1e6]/50">
                                        {label}
                                    </p>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#f4f1e6]/45">
                            <ShieldCheck className="size-4 text-[#f2c14e]" />
                            Data wajah disimpan terenkripsi dan hanya dipakai
                            untuk check-in.
                        </div>
                    </section>

                    <section className="relative">
                        <div
                            className="relative overflow-hidden rounded-[2rem] border border-[#f4f1e6]/20 bg-[#f4f1e6] p-5 text-[#0b2b2a] shadow-[0_30px_80px_rgba(0,0,0,0.35)] md:p-7"
                            aria-busy={busy}
                        >
                            {busy &&
                                (step === 'register' || step === 'checkin') && (
                                    <LoadingOverlay message={message} />
                                )}
                            <div className="flex items-center justify-between border-b border-dashed border-[#0b2b2a]/25 pb-4">
                                <div>
                                    <p className="font-mono text-[10px] tracking-[0.25em] uppercase">
                                        Loket digital
                                    </p>
                                    <p className="mt-1 text-xl font-semibold">
                                        {step === 'welcome' &&
                                            'Mulai kunjungan'}
                                        {step === 'camera' && 'Pindai wajah'}
                                        {step === 'register' && 'Tamu baru'}
                                        {step === 'checkin' && 'Check-in tamu'}
                                        {step === 'active' && 'Kunjungan aktif'}
                                        {step === 'ticket' && 'Nomor antrean'}
                                    </p>
                                </div>
                                <span className="flex size-11 items-center justify-center rounded-full bg-[#0b2b2a] text-[#f2c14e]">
                                    {step === 'register' ? (
                                        <UserRound className="size-5" />
                                    ) : step === 'checkin' ? (
                                        <Check className="size-5" />
                                    ) : (
                                        <Camera className="size-5" />
                                    )}
                                </span>
                            </div>

                            <div className="mt-5">
                                {step === 'welcome' && (
                                    <div className="flex min-h-[360px] flex-col items-center justify-center gap-6 text-center">
                                        <div className="flex size-28 items-center justify-center rounded-full border-2 border-dashed border-[#0b2b2a]/30 bg-[#0b2b2a]/5">
                                            <ScanFace className="size-12 text-[#0b2b2a]/60" />
                                        </div>
                                        <div className="max-w-sm">
                                            <p className="text-lg font-medium">
                                                Sentuh tombol di bawah untuk
                                                menyalakan kamera.
                                            </p>
                                            <p className="mt-2 text-sm text-[#0b2b2a]/60">
                                                Tidak perlu mengisi formulir
                                                panjang jika wajah sudah
                                                terdaftar.
                                            </p>
                                        </div>
                                        <Button
                                            size="lg"
                                            className="h-14 rounded-full bg-[#0b2b2a] px-8 text-base text-[#f4f1e6] hover:bg-[#174544]"
                                            onClick={startCamera}
                                            disabled={busy}
                                        >
                                            {busy ? (
                                                <LoaderCircle className="size-5 animate-spin" />
                                            ) : (
                                                <Camera className="size-5" />
                                            )}
                                            Nyalakan kamera
                                        </Button>
                                        {!modelsReady && !modelError && (
                                            <p className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                                Menyiapkan pengenalan wajah;
                                                kamera tetap bisa dinyalakan
                                            </p>
                                        )}
                                    </div>
                                )}

                                {(step === 'camera' ||
                                    step === 'register' ||
                                    step === 'checkin') && (
                                    <div className="grid gap-5">
                                        <div className="relative overflow-hidden rounded-2xl bg-[#0b2b2a]">
                                            <video
                                                ref={videoRef}
                                                muted
                                                playsInline
                                                className="aspect-video w-full scale-x-[-1] object-cover"
                                            />
                                            <div className="pointer-events-none absolute inset-0">
                                                <svg
                                                    viewBox="0 0 160 90"
                                                    preserveAspectRatio="xMidYMax meet"
                                                    className={`h-full w-full transition-colors ${holdProgress > 0 ? 'text-emerald-400' : 'text-[#f2c14e]'}`}
                                                    aria-hidden="true"
                                                >
                                                    <g
                                                        fill="none"
                                                        stroke="currentColor"
                                                        strokeWidth="2.5"
                                                        strokeDasharray="7 6"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                    >
                                                        {/* Kepala */}
                                                        <ellipse
                                                            cx="80"
                                                            cy="34"
                                                            rx="21"
                                                            ry="27"
                                                            vectorEffect="non-scaling-stroke"
                                                        />
                                                        {/* Leher + bahu kiri */}
                                                        <path
                                                            d="M71 58 C70 63 62 64 48 67 C30 71 20 77 20 90"
                                                            vectorEffect="non-scaling-stroke"
                                                        />
                                                        {/* Leher + bahu kanan */}
                                                        <path
                                                            d="M89 58 C90 63 98 64 112 67 C130 71 140 77 140 90"
                                                            vectorEffect="non-scaling-stroke"
                                                        />
                                                    </g>
                                                </svg>
                                            </div>
                                            {!cameraReady && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-[#0b2b2a]/80">
                                                    <LoaderCircle className="size-7 animate-spin text-[#f2c14e]" />
                                                </div>
                                            )}
                                        </div>
                                        <canvas
                                            ref={canvasRef}
                                            className="hidden"
                                        />
                                        <div
                                            className="h-1.5 overflow-hidden rounded-full bg-[#0b2b2a]/10"
                                            role="progressbar"
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                            aria-valuenow={Math.round(
                                                holdProgress * 100,
                                            )}
                                        >
                                            <div
                                                className="h-full rounded-full bg-emerald-500 transition-[width] duration-200"
                                                style={{
                                                    width: `${holdProgress * 100}%`,
                                                }}
                                            />
                                        </div>
                                        <p className="min-h-5 text-center text-sm text-[#0b2b2a]/65">
                                            {message}
                                        </p>
                                        {!modelsReady && !modelError && (
                                            <p className="text-center font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                                Menyiapkan pengenalan wajah...
                                            </p>
                                        )}
                                    </div>
                                )}

                                {step === 'camera' && (
                                    <div className="mt-4 flex justify-end">
                                        <Button
                                            variant="outline"
                                            size="lg"
                                            className="h-13 rounded-full border-[#0b2b2a]/25 text-[#0b2b2a]"
                                            onClick={reset}
                                            disabled={busy}
                                        >
                                            <ArrowLeft className="size-5" />
                                            Batal
                                        </Button>
                                    </div>
                                )}

                                {step === 'checkin' && matched && (
                                    <form
                                        className="mt-1 grid gap-4"
                                        onSubmit={(event) => {
                                            event.preventDefault();
                                            void submitCheckIn();
                                        }}
                                    >
                                        <div className="rounded-2xl border border-[#0b2b2a]/15 bg-[#0b2b2a]/5 p-4">
                                            <p className="font-mono text-[10px] tracking-[0.2em] text-[#0b2b2a]/50 uppercase">
                                                Tamu dikenali
                                            </p>
                                            <p className="mt-1 text-xl font-semibold">
                                                {matched.name}
                                            </p>
                                            <p className="text-sm text-[#0b2b2a]/60">
                                                {matched.origin}
                                                {matched.visits_this_year !==
                                                    undefined &&
                                                    ` · ${matched.visits_this_year} kunjungan tahun ini`}
                                            </p>
                                        </div>

                                        <Field label="Keperluan kunjungan">
                                            <input
                                                required
                                                value={checkInPurpose}
                                                onChange={(event) =>
                                                    setCheckInPurpose(
                                                        event.target.value,
                                                    )
                                                }
                                                className={fieldClass}
                                                placeholder="Contoh: Koordinasi program"
                                            />
                                        </Field>

                                        <Field label="Department tujuan">
                                            <select
                                                required
                                                value={checkInDepartment}
                                                onChange={(event) =>
                                                    setCheckInDepartment(
                                                        event.target.value,
                                                    )
                                                }
                                                className={fieldClass}
                                            >
                                                <option value="">
                                                    Pilih department
                                                </option>
                                                {departments.map(
                                                    (department) => (
                                                        <option
                                                            key={department.id}
                                                            value={
                                                                department.id
                                                            }
                                                        >
                                                            {department.name}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </Field>

                                        <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                                            <Button
                                                type="submit"
                                                size="lg"
                                                className="h-13 flex-1 rounded-full bg-[#0b2b2a] text-[#f4f1e6] hover:bg-[#174544]"
                                                disabled={busy}
                                            >
                                                {busy ? (
                                                    <LoaderCircle className="size-5 animate-spin" />
                                                ) : (
                                                    <Check className="size-5" />
                                                )}
                                                Ambil nomor antrean
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="lg"
                                                className="h-13 rounded-full border-[#0b2b2a]/25 text-[#0b2b2a]"
                                                onClick={reset}
                                                disabled={busy}
                                            >
                                                Batal
                                            </Button>
                                        </div>
                                    </form>
                                )}

                                {step === 'register' && (
                                    <form
                                        className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1"
                                        onSubmit={(event) => {
                                            event.preventDefault();
                                            void submitRegistration();
                                        }}
                                    >
                                        <p className="text-sm text-[#0b2b2a]/60">
                                            Data ini disimpan untuk kunjungan
                                            berikutnya. Wajah diambil tiga
                                            sampel saat menyimpan.
                                        </p>

                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field label="Nama lengkap">
                                                <input
                                                    required
                                                    value={registration.name}
                                                    onChange={(event) =>
                                                        updateRegistration(
                                                            'name',
                                                            event.target.value,
                                                        )
                                                    }
                                                    className={fieldClass}
                                                />
                                            </Field>
                                            <Field label="Nomor WhatsApp">
                                                <input
                                                    required
                                                    value={registration.phone}
                                                    onChange={(event) =>
                                                        updateRegistration(
                                                            'phone',
                                                            event.target.value,
                                                        )
                                                    }
                                                    className={fieldClass}
                                                    inputMode="tel"
                                                />
                                            </Field>
                                        </div>

                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Field label="Instansi / asal">
                                                <input
                                                    required
                                                    value={registration.origin}
                                                    onChange={(event) =>
                                                        updateRegistration(
                                                            'origin',
                                                            event.target.value,
                                                        )
                                                    }
                                                    className={fieldClass}
                                                />
                                            </Field>
                                            <Field label="Email (opsional)">
                                                <input
                                                    type="email"
                                                    value={registration.email}
                                                    onChange={(event) =>
                                                        updateRegistration(
                                                            'email',
                                                            event.target.value,
                                                        )
                                                    }
                                                    className={fieldClass}
                                                />
                                            </Field>
                                        </div>

                                        <Field label="Alamat (opsional)">
                                            <input
                                                value={registration.address}
                                                onChange={(event) =>
                                                    updateRegistration(
                                                        'address',
                                                        event.target.value,
                                                    )
                                                }
                                                className={fieldClass}
                                            />
                                        </Field>

                                        <Field label="Keperluan kunjungan">
                                            <input
                                                required
                                                value={registration.purpose}
                                                onChange={(event) =>
                                                    updateRegistration(
                                                        'purpose',
                                                        event.target.value,
                                                    )
                                                }
                                                className={fieldClass}
                                            />
                                        </Field>

                                        <Field label="Department tujuan">
                                            <select
                                                required
                                                value={
                                                    registration.department_id
                                                }
                                                onChange={(event) =>
                                                    updateRegistration(
                                                        'department_id',
                                                        event.target.value,
                                                    )
                                                }
                                                className={fieldClass}
                                            >
                                                <option value="">
                                                    Pilih department
                                                </option>
                                                {departments.map(
                                                    (department) => (
                                                        <option
                                                            key={department.id}
                                                            value={
                                                                department.id
                                                            }
                                                        >
                                                            {department.name}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </Field>

                                        <Field label="Catatan (opsional)">
                                            <textarea
                                                value={registration.notes}
                                                onChange={(event) =>
                                                    updateRegistration(
                                                        'notes',
                                                        event.target.value,
                                                    )
                                                }
                                                className={`${fieldClass} min-h-20 resize-y`}
                                            />
                                        </Field>

                                        <label className="flex items-start gap-3 rounded-xl border border-[#0b2b2a]/15 bg-[#0b2b2a]/5 p-3 text-sm">
                                            <input
                                                type="checkbox"
                                                checked={registration.consent}
                                                onChange={(event) =>
                                                    updateRegistration(
                                                        'consent',
                                                        event.target.checked,
                                                    )
                                                }
                                                className="mt-0.5 size-4 accent-[#0b2b2a]"
                                            />
                                            <span>
                                                Saya setuju data wajah dan
                                                kunjungan saya disimpan untuk
                                                keperluan buku tamu.
                                            </span>
                                        </label>

                                        <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                                            <Button
                                                type="submit"
                                                size="lg"
                                                className="h-13 flex-1 rounded-full bg-[#0b2b2a] text-[#f4f1e6] hover:bg-[#174544]"
                                                disabled={busy}
                                            >
                                                {busy ? (
                                                    <LoaderCircle className="size-5 animate-spin" />
                                                ) : (
                                                    <ScanFace className="size-5" />
                                                )}
                                                Daftar & check-in
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="lg"
                                                className="h-13 rounded-full border-[#0b2b2a]/25 text-[#0b2b2a]"
                                                onClick={reset}
                                                disabled={busy}
                                            >
                                                Batal
                                            </Button>
                                        </div>
                                    </form>
                                )}

                                {step === 'ticket' && ticket && (
                                    <div className="flex min-h-[360px] flex-col items-center justify-center gap-5 text-center">
                                        <p className="text-sm text-[#0b2b2a]/60">
                                            Check-in berhasil. Nomor antrean
                                            Anda
                                        </p>
                                        <p className="font-mono text-7xl font-semibold tracking-[-0.04em] md:text-8xl">
                                            {ticket.visit.queue_label}
                                        </p>
                                        <div className="rounded-2xl bg-[#0b2b2a] px-6 py-3 text-[#f4f1e6]">
                                            <p className="font-mono text-[10px] tracking-[0.2em] text-[#f2c14e] uppercase">
                                                Silakan menuju pos
                                            </p>
                                            <p className="text-2xl font-semibold">
                                                {ticket.visit.department?.name}
                                            </p>
                                        </div>
                                        <p className="max-w-sm text-sm text-[#0b2b2a]/60">
                                            Perhatikan layar ruang tunggu. Nomor
                                            Anda akan dipanggil.
                                        </p>

                                        {(ticket.print === 'idle' ||
                                            ticket.print === 'error') && (
                                            <div className="flex w-full max-w-sm flex-col gap-3">
                                                {ticket.print === 'error' && (
                                                    <p className="text-sm text-red-700">
                                                        {ticket.error}
                                                    </p>
                                                )}
                                                <Button
                                                    size="lg"
                                                    className="h-14 rounded-full bg-[#0b2b2a] text-base text-[#f4f1e6] hover:bg-[#174544]"
                                                    onClick={requestPrint}
                                                >
                                                    <Printer className="size-5" />
                                                    Cetak nomor antrean
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="lg"
                                                    className="h-12 rounded-full border-[#0b2b2a]/25 text-[#0b2b2a]"
                                                    onClick={() =>
                                                        setTicket({
                                                            ...ticket,
                                                            print: 'declined',
                                                        })
                                                    }
                                                >
                                                    Tidak perlu cetak
                                                </Button>
                                            </div>
                                        )}
                                        {ticket.print === 'printing' && (
                                            <p className="flex items-center gap-2 text-sm">
                                                <LoaderCircle className="size-4 animate-spin" />
                                                Mengirim ke printer...
                                            </p>
                                        )}
                                        {ticket.print === 'queued' && (
                                            <p className="flex items-center gap-2 font-medium">
                                                <Check className="size-5" />
                                                Struk sedang dicetak. Silakan
                                                ambil di printer.
                                            </p>
                                        )}
                                        {ticket.print === 'declined' && (
                                            <p className="text-sm text-[#0b2b2a]/60">
                                                Terima kasih.
                                            </p>
                                        )}
                                    </div>
                                )}

                                {step === 'active' && matched && (
                                    <div className="flex min-h-[360px] flex-col items-center justify-center gap-5 text-center">
                                        <span className="flex size-16 items-center justify-center rounded-full bg-[#f2c14e] text-[#0b2b2a]">
                                            <Check className="size-7" />
                                        </span>
                                        <div>
                                            <p className="text-xl font-semibold">
                                                {matched.name} masih dalam
                                                kunjungan aktif.
                                            </p>
                                            <p className="mt-2 text-sm text-[#0b2b2a]/60">
                                                Selesaikan kunjungan sebelumnya
                                                sebelum check-in lagi.
                                            </p>
                                        </div>
                                        {matched.statusUrl && (
                                            <Button
                                                size="lg"
                                                className="h-13 rounded-full bg-[#0b2b2a] px-8 text-[#f4f1e6] hover:bg-[#174544]"
                                                onClick={() =>
                                                    router.visit(
                                                        matched.statusUrl!,
                                                    )
                                                }
                                            >
                                                Lihat status kunjungan
                                            </Button>
                                        )}
                                        <Button
                                            variant="outline"
                                            className="rounded-full border-[#0b2b2a]/25 text-[#0b2b2a]"
                                            onClick={reset}
                                        >
                                            Kembali
                                        </Button>
                                    </div>
                                )}

                                {formError && (
                                    <p className="mt-4 rounded-xl border border-red-900/20 bg-red-900/10 px-4 py-3 text-sm text-red-900">
                                        {formError}
                                    </p>
                                )}

                                {(cameraError || modelError) && (
                                    <div className="mt-4 rounded-xl border border-red-900/20 bg-red-900/10 px-4 py-3 text-sm text-red-900">
                                        {cameraError && (
                                            <>
                                                <p>{cameraError}</p>
                                                <p className="mt-1 text-xs opacity-75">
                                                    Gunakan localhost atau
                                                    HTTPS, lalu izinkan akses
                                                    kamera.
                                                </p>
                                            </>
                                        )}
                                        {modelError && (
                                            <p
                                                className={
                                                    cameraError ? 'mt-3' : ''
                                                }
                                            >
                                                {modelError}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="mt-6 flex items-center justify-between border-t border-dashed border-[#0b2b2a]/25 pt-4 font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/45 uppercase">
                                <span>Privasi terjaga</span>
                                <span>Nomor antrean otomatis</span>
                            </div>
                        </div>
                    </section>
                </main>
            </div>
        </>
    );
}

const fieldClass =
    'h-11 w-full rounded-xl border border-[#0b2b2a]/20 bg-white/60 px-3 text-sm text-[#0b2b2a] outline-none transition placeholder:text-[#0b2b2a]/35 focus:border-[#0b2b2a] focus:ring-2 focus:ring-[#0b2b2a]/15';

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="grid gap-1.5">
            <span className="font-mono text-[10px] tracking-[0.18em] text-[#0b2b2a]/55 uppercase">
                {label}
            </span>
            {children}
        </label>
    );
}

function LoadingOverlay({ message }: { message: string }) {
    return (
        <div
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#f4f1e6]/90 p-6 text-center backdrop-blur-sm"
            role="status"
            aria-live="polite"
        >
            <span className="flex size-16 items-center justify-center rounded-full bg-[#0b2b2a] text-[#f2c14e]">
                <LoaderCircle className="size-8 animate-spin" />
            </span>
            <div>
                <p className="text-lg font-semibold">Sedang diproses</p>
                <p className="mt-1 text-sm text-[#0b2b2a]/65">{message}</p>
                <p className="mt-3 font-mono text-[10px] tracking-[0.2em] text-[#0b2b2a]/45 uppercase">
                    Mohon tunggu, jangan tutup halaman
                </p>
            </div>
        </div>
    );
}
