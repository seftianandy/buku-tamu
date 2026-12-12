<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    useTemplateRef,
    watch,
} from 'vue';
import KioskClock from '@/components/kiosk/KioskClock.vue';
import KioskField from '@/components/kiosk/KioskField.vue';
import KioskHudCorners from '@/components/kiosk/KioskHudCorners.vue';
import KioskIcon from '@/components/kiosk/KioskIcon.vue';
import KioskLoadingOverlay from '@/components/kiosk/KioskLoadingOverlay.vue';
import KioskReturnCountdown from '@/components/kiosk/KioskReturnCountdown.vue';
import KioskScreensaver from '@/components/kiosk/KioskScreensaver.vue';
import KioskSpaceBackdrop from '@/components/kiosk/KioskSpaceBackdrop.vue';
import { csrfHeaders } from '@/lib/csrf';
import { useFaceScanner, wait } from '@/lib/face-scanner';
import type { KioskIconName } from '@/lib/kiosk-icons';
import {
    focusFirstField,
    handleFormEnter,
    useIdleTimer,
} from '@/lib/kiosk-keyboard';
import { data as displayData } from '@/routes/display';
import {
    checkIn,
    print as printTicket,
    recognize,
    register as registerVisitor,
} from '@/routes/kiosk';
import type {
    Department,
    DisplayAdvertisement,
    Visit,
    VisitorSummary,
} from '@/types';

type Step = 'welcome' | 'camera' | 'register' | 'checkin' | 'active' | 'ticket';

type PrintState = 'idle' | 'printing' | 'queued' | 'declined' | 'error';

type TicketState = {
    visit: Visit;
    token: string;
    print: PrintState;
    error?: string;
};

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

const props = defineProps<{
    departments: Department[];
    ticketReturnSeconds: number;
    screensaverSeconds: number;
    institution: string;
    advertisements: DisplayAdvertisement[];
    paired: boolean;
}>();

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

const TICKET_IDLE_TIMEOUT_MS = 30_000;
const TICKET_DECLINED_TIMEOUT_MS = 1_500;
const RECOGNIZE_FRAMES = 3;
const REGISTRATION_SAMPLES = 3;
const ORBIT_LOCK_RADIUS = 108;
const ORBIT_LOCK_CIRCUMFERENCE = 2 * Math.PI * ORBIT_LOCK_RADIUS;

const stepTitles: Record<Step, string> = {
    welcome: 'Mulai kunjungan',
    camera: 'Pemindaian biometrik',
    register: 'Registrasi tamu baru',
    checkin: 'Konfirmasi kunjungan',
    active: 'Kunjungan masih aktif',
    ticket: 'Nomor antrean terbit',
};

const stepIcons: Record<Step, KioskIconName> = {
    welcome: 'satellite',
    camera: 'scan-face',
    register: 'user-round',
    checkin: 'check',
    active: 'clock-3',
    ticket: 'orbit',
};

const missionSteps = [
    {
        code: '01',
        label: 'Pindai wajah',
        description: 'Kamera mengenali wajah Anda secara otomatis.',
    },
    {
        code: '02',
        label: 'Lengkapi keperluan',
        description: 'Pilih department tujuan dan agenda kunjungan.',
    },
    {
        code: '03',
        label: 'Terima nomor antrean',
        description: 'Cetak struk atau pantau status secara online.',
    },
] as const;

const fieldClass =
    'h-12 w-full rounded-xl border border-slate-200 bg-white/85 px-4 text-[15px] text-slate-800 outline-none transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-forest-500/70 focus:ring-4 focus:ring-forest-500/15';
const buttonBase =
    'inline-flex cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-xl text-[15px] font-semibold outline-none transition focus-visible:ring-4 focus-visible:ring-forest-500/25 disabled:pointer-events-none disabled:opacity-50';
const primaryButton = `${buttonBase} h-14 bg-gradient-to-r from-forest-500 to-forest-700 px-6 text-white shadow-[0_12px_30px_-12px_rgba(46,102,68,0.6)] hover:from-forest-400 hover:to-forest-600 active:scale-[0.99]`;
const secondaryButton = `${buttonBase} h-14 border border-slate-300 bg-white px-6 font-medium text-slate-700 hover:border-slate-400 hover:bg-forest-50 hover:text-slate-900`;
const kbdBase =
    'rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold';
const primaryKbd = `${kbdBase} border-white/35 bg-white/15 text-white/90`;
const secondaryKbd = `${kbdBase} border-slate-300 bg-slate-200/80 text-slate-600`;

/** Steps where an untouched kiosk falls back to the screensaver. */
const IDLE_STEPS: readonly Step[] = [
    'welcome',
    'register',
    'checkin',
    'active',
];

const video = useTemplateRef<HTMLVideoElement>('video');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const checkInForm = useTemplateRef<HTMLFormElement>('checkInForm');
const registerForm = useTemplateRef<HTMLFormElement>('registerForm');
const scanner = useFaceScanner(video, canvas);
const {
    backend,
    modelsReady,
    modelError,
    cameraReady,
    cameraError,
    holdProgress,
} = scanner;

const step = ref<Step>('welcome');
const busy = ref(false);
const formError = ref<string | null>(null);
const message = ref('Kamera siap digunakan.');
const matched = ref<MatchedVisitor | null>(null);
const registration = ref<RegistrationForm>({ ...emptyRegistration });
const checkInPurpose = ref('');
const checkInDepartment = ref('');
const ticket = ref<TicketState | null>(null);
const screensaver = ref(false);
const screensaverAds = ref<DisplayAdvertisement[]>([...props.advertisements]);
/** Registration samples are being taken: the camera is shown full screen again. */
const capturing = ref(false);

/** Mencegah pemindaian otomatis terpicu dua kali untuk satu penguncian wajah. */
let autoScanTriggered = false;

const isFaceLocked = computed(() => holdProgress.value > 0);
const lockStrokeOffset = computed(
    () =>
        ORBIT_LOCK_CIRCUMFERENCE *
        (1 - Math.min(1, Math.max(0, holdProgress.value))),
);
const holdPercent = computed(() => Math.round(holdProgress.value * 100));
/** Keyboard legend in the console footer for the current step. */
const keyboardHint = computed<{ enter: string; escape?: string } | null>(() => {
    switch (step.value) {
        case 'welcome':
            return { enter: 'mulai pindai' };
        case 'register':
        case 'checkin':
            return { enter: 'kolom berikutnya', escape: 'batal' };
        case 'active':
            return { enter: 'lihat status', escape: 'kembali' };
        case 'ticket':
            return ticket.value?.print === 'idle' ||
                ticket.value?.print === 'error'
                ? { enter: 'cetak', escape: 'lewati' }
                : ticket.value?.print === 'queued'
                  ? { enter: 'selesai' }
                  : null;
        default:
            return null;
    }
});

/** The camera stays mounted during registration: its samples are taken on submit. */
const showVideoPanel = computed(
    () => step.value === 'camera' || step.value === 'register',
);
const cameraFullScreen = computed(
    () => step.value === 'camera' || capturing.value,
);
const idleEnabled = computed(
    () =>
        props.paired &&
        !screensaver.value &&
        !busy.value &&
        IDLE_STEPS.includes(step.value),
);

/** Posisi tamu dalam tiga tahap misi check-in. */
const missionIndex = computed(() => {
    switch (step.value) {
        case 'welcome':
        case 'camera':
            return 0;
        case 'ticket':
            return 2;
        default:
            return 1;
    }
});

const sensorStatus = computed(() => {
    if (modelError.value) {
        return { label: 'Sensor offline', dot: 'bg-rose-400' };
    }

    if (modelsReady.value) {
        return {
            label:
                backend.value === 'cpu'
                    ? 'Biometrik aktif · CPU'
                    : 'Biometrik aktif · GPU',
            dot: 'bg-emerald-400',
        };
    }

    return {
        label: 'Kalibrasi sensor',
        dot: 'animate-signal-blink bg-amber-400',
    };
});

const bracketClass = computed(() =>
    isFaceLocked.value ? 'border-emerald-500' : 'border-forest-500/80',
);

const visitorInitials = computed(() =>
    (matched.value?.name ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join(''),
);

function ticketReturnDelay(printState: PrintState): number {
    switch (printState) {
        case 'queued':
            return props.ticketReturnSeconds * 1_000;
        case 'declined':
            return TICKET_DECLINED_TIMEOUT_MS;
        default:
            return TICKET_IDLE_TIMEOUT_MS;
    }
}

watch(
    [step, cameraReady, modelsReady, busy],
    (
        [currentStep, isCameraReady, areModelsReady, isBusy],
        _previous,
        onCleanup,
    ) => {
        if (
            currentStep !== 'camera' ||
            !isCameraReady ||
            !areModelsReady ||
            isBusy ||
            autoScanTriggered
        ) {
            return;
        }

        const stopGuide = scanner.startFaceGuide({
            onHint: (hint) => {
                message.value = hint;
            },
            onLocked: () => {
                autoScanTriggered = true;
                message.value = 'Memindai wajah...';
                void scanFace();
            },
            onIdle: reset,
        });

        onCleanup(stopGuide);
    },
);

watch(
    [step, () => ticket.value?.print],
    ([currentStep, printState], _previous, onCleanup) => {
        if (currentStep !== 'ticket' || !printState) {
            return;
        }

        const timer = window.setTimeout(reset, ticketReturnDelay(printState));

        onCleanup(() => window.clearTimeout(timer));
    },
);

useIdleTimer(() => props.screensaverSeconds, idleEnabled, showScreensaver);

function showScreensaver(): void {
    reset();
    screensaver.value = true;
    void refreshScreensaverAds();
}

/** Pick up advertisements changed by the admin without reloading the kiosk. */
async function refreshScreensaverAds(): Promise<void> {
    try {
        const response = await fetch(displayData.url(), {
            headers: { Accept: 'application/json' },
        });

        if (response.ok) {
            const payload = (await response.json()) as {
                advertisements?: DisplayAdvertisement[];
            };

            screensaverAds.value = payload.advertisements ?? [];
        }
    } catch {
        // Offline: keep showing the advertisements we already have.
    }
}

function focusForm(form: () => HTMLFormElement | null): void {
    void nextTick(() => focusFirstField(form()));
}

/** Enter / Esc shortcuts for the screens that are not forms. */
function handleKioskKeydown(event: KeyboardEvent): void {
    if (
        screensaver.value ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat
    ) {
        return;
    }

    if (event.key === 'Escape') {
        handleEscape(event);

        return;
    }

    const target = event.target;

    if (
        event.key !== 'Enter' ||
        (target instanceof Element &&
            target.closest('button, a, input, select, textarea, form'))
    ) {
        return;
    }

    switch (step.value) {
        case 'welcome':
            event.preventDefault();

            if (!busy.value) {
                void startCamera();
            }

            break;
        case 'active':
            event.preventDefault();

            if (matched.value?.statusUrl) {
                viewActiveVisitStatus();
            } else {
                reset();
            }

            break;
        case 'ticket':
            event.preventDefault();

            if (
                ticket.value?.print === 'idle' ||
                ticket.value?.print === 'error'
            ) {
                void requestPrint();
            } else if (ticket.value?.print === 'queued') {
                reset();
            }

            break;
    }
}

function handleEscape(event: KeyboardEvent): void {
    if (busy.value || step.value === 'welcome') {
        return;
    }

    event.preventDefault();

    if (
        step.value === 'ticket' &&
        (ticket.value?.print === 'idle' || ticket.value?.print === 'error')
    ) {
        declinePrint();
    } else {
        reset();
    }
}

onMounted(() => window.addEventListener('keydown', handleKioskKeydown));
onBeforeUnmount(() =>
    window.removeEventListener('keydown', handleKioskKeydown),
);

/** Beri browser kesempatan menggambar overlay loading sebelum pekerjaan berat dimulai. */
function nextPaint(): Promise<void> {
    return new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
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

async function startCamera(): Promise<void> {
    formError.value = null;
    busy.value = true;

    try {
        if (await scanner.openCamera()) {
            autoScanTriggered = false;
            step.value = 'camera';
            message.value = 'Posisikan wajah di dalam bingkai orbital.';
        }
    } finally {
        busy.value = false;
    }
}

async function scanFace(): Promise<void> {
    busy.value = true;
    formError.value = null;
    message.value = 'Memverifikasi biometrik wajah...';

    try {
        const descriptor = await scanner.captureDescriptor(RECOGNIZE_FRAMES);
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
            matched.value = {
                ...data.visitor,
                activeVisit: data.active_visit ?? null,
                statusUrl: data.status_url ?? null,
            };

            if (data.active_visit) {
                scanner.stopCamera();
                step.value = 'active';
                message.value = 'Tamu masih memiliki kunjungan aktif.';
            } else {
                scanner.stopCamera();
                step.value = 'checkin';
                checkInPurpose.value = '';
                checkInDepartment.value = '';
                message.value = 'Wajah dikenali. Lengkapi keperluan kunjungan.';
                focusForm(() => checkInForm.value);
            }
        } else {
            step.value = 'register';
            message.value =
                'Wajah belum terdaftar. Isi data untuk kunjungan pertama.';
            focusForm(() => registerForm.value);
        }
    } catch (error) {
        autoScanTriggered = false;
        scanner.resetHold();
        formError.value =
            error instanceof Error ? error.message : 'Wajah gagal dipindai.';
    } finally {
        busy.value = false;
    }
}

async function submitCheckIn(): Promise<void> {
    busy.value = true;
    formError.value = null;
    message.value = 'Memproses check-in...';
    await nextPaint();

    try {
        const response = await fetch(checkIn.url(), {
            method: 'POST',
            headers: {
                ...csrfHeaders(),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                purpose: checkInPurpose.value,
                department_id: checkInDepartment.value,
            }),
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(errorMessage(data, 'Check-in gagal.'));
        }

        scanner.stopCamera();
        showTicket(data.visit, data.public_token);
    } catch (error) {
        formError.value =
            error instanceof Error ? error.message : 'Check-in gagal.';
    } finally {
        busy.value = false;
    }
}

async function submitRegistration(): Promise<void> {
    if (!registration.value.consent) {
        formError.value = 'Persetujuan penyimpanan data wajib dicentang.';

        return;
    }

    busy.value = true;
    formError.value = null;
    message.value = 'Menyiapkan pemindaian wajah...';
    await nextPaint();

    try {
        const descriptors: number[][] = [];
        capturing.value = true;

        for (let sample = 0; sample < REGISTRATION_SAMPLES; sample++) {
            if (sample > 0) {
                await wait(450);
            }

            message.value = `Tatap kamera · sampel wajah ${sample + 1} dari ${REGISTRATION_SAMPLES}`;
            descriptors.push(await scanner.captureDescriptor(1));
        }

        const photo = await scanner.capturePhoto();
        capturing.value = false;
        message.value = 'Menyimpan foto dan data tamu...';
        await nextPaint();
        const body = new FormData();

        Object.entries(registration.value).forEach(([key, value]) => {
            body.append(
                key,
                key === 'consent' ? (value ? '1' : '') : String(value),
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
            matched.value = {
                id: 0,
                name: data.matched.name,
                origin: data.matched.origin,
                visits_this_year: undefined,
            };
            checkInPurpose.value = registration.value.purpose;
            checkInDepartment.value = registration.value.department_id;
            scanner.stopCamera();
            step.value = 'checkin';
            message.value = 'Wajah sudah terdaftar. Lanjutkan check-in.';
            focusForm(() => checkInForm.value);

            return;
        }

        if (!response.ok) {
            throw new Error(errorMessage(data, 'Pendaftaran gagal.'));
        }

        scanner.stopCamera();
        showTicket(data.visit, data.public_token);
    } catch (error) {
        formError.value =
            error instanceof Error ? error.message : 'Pendaftaran gagal.';
    } finally {
        capturing.value = false;
        busy.value = false;
    }
}

function showTicket(visit: Visit, token: string): void {
    ticket.value = { visit, token, print: 'idle' };
    step.value = 'ticket';
}

async function requestPrint(): Promise<void> {
    const current = ticket.value;

    if (!current) {
        return;
    }

    ticket.value = { ...current, print: 'printing' };

    try {
        const response = await fetch(
            printTicket.url({ token: current.token }),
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

        ticket.value = { ...current, print: 'queued' };
    } catch (error) {
        ticket.value = {
            ...current,
            print: 'error',
            error:
                error instanceof Error ? error.message : 'Struk gagal dikirim.',
        };
    }
}

function declinePrint(): void {
    if (ticket.value) {
        ticket.value = { ...ticket.value, print: 'declined' };
    }
}

function viewActiveVisitStatus(): void {
    if (matched.value?.statusUrl) {
        router.visit(matched.value.statusUrl);
    }
}

function reset(): void {
    capturing.value = false;
    ticket.value = null;
    scanner.stopCamera();
    scanner.resetHold();
    scanner.clearCameraError();
    autoScanTriggered = false;
    step.value = 'welcome';
    matched.value = null;
    registration.value = { ...emptyRegistration };
    checkInPurpose.value = '';
    checkInDepartment.value = '';
    formError.value = null;
    message.value = 'Kamera siap digunakan.';
}
</script>

<template>
    <!-- Perangkat belum dipasangkan -->
    <template v-if="!paired">
        <Head title="Kiosk belum dipasangkan" />
        <div
            class="relative flex min-h-dvh items-center justify-center overflow-hidden p-6 text-center text-slate-800"
        >
            <KioskSpaceBackdrop />
            <div
                class="animate-hud-enter relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-amber-500/20 bg-white/95 p-8 shadow-[0_40px_120px_-40px_rgba(15,23,42,0.25)]"
            >
                <div
                    class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-500/60 to-transparent"
                />
                <div
                    class="mx-auto flex size-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700"
                >
                    <KioskIcon name="lock-keyhole" class="size-7" />
                </div>
                <p
                    class="mt-6 font-mono text-[11px] tracking-[0.3em] text-amber-600 uppercase"
                >
                    Terminal terkunci
                </p>
                <h1 class="mt-3 text-2xl font-semibold tracking-tight">
                    Perangkat ini belum dipasangkan
                </h1>
                <p class="mt-3 text-sm leading-relaxed text-slate-500">
                    Minta admin membuka tautan pairing dari halaman Konfigurasi
                    di perangkat ini untuk mengaktifkan kiosk.
                </p>
            </div>
        </div>
    </template>

    <template v-else>
        <Head title="Buku Tamu" />

        <div
            class="relative flex min-h-dvh flex-col overflow-x-hidden text-slate-800 selection:bg-forest-200"
        >
            <KioskSpaceBackdrop />

            <!-- Command bar -->
            <header
                class="relative z-10 border-b border-slate-200/80 bg-white/75"
            >
                <div
                    class="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10"
                >
                    <div class="flex items-center gap-3">
                        <span
                            class="relative flex size-11 items-center justify-center"
                        >
                            <img
                                src="/logo.webp"
                                alt=""
                                class="size-11 rounded-xl object-contain"
                            />
                            <span
                                class="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white"
                                :class="sensorStatus.dot"
                            />
                        </span>
                        <div class="leading-tight">
                            <p
                                class="font-mono text-[11px] font-semibold tracking-[0.32em] text-forest-700 uppercase"
                            >
                                Buku Tamu
                            </p>
                            <p class="text-xs text-slate-500 sm:text-sm">
                                Terminal layanan mandiri
                            </p>
                        </div>
                    </div>

                    <div class="flex items-center gap-3 sm:gap-5">
                        <div
                            class="hidden items-center gap-2.5 rounded-lg border border-slate-200 bg-forest-50 px-3 py-2 md:flex"
                        >
                            <KioskIcon
                                name="cpu"
                                class="size-4 text-slate-500"
                            />
                            <span
                                class="size-1.5 rounded-full"
                                :class="sensorStatus.dot"
                            />
                            <span
                                class="font-mono text-[10px] tracking-[0.18em] text-slate-600 uppercase"
                            >
                                {{ sensorStatus.label }}
                            </span>
                        </div>

                        <KioskClock class="hidden sm:block" />

                        <a
                            href="/login"
                            class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-forest-50 px-3.5 text-sm font-medium text-slate-600 transition hover:border-forest-500/40 hover:text-slate-900"
                        >
                            <KioskIcon name="log-in" class="size-4" />
                            <span class="hidden sm:inline">Petugas</span>
                        </a>
                    </div>
                </div>
            </header>

            <main
                class="relative z-10 mx-auto grid w-full max-w-[1440px] flex-1 content-start gap-6 px-4 py-5 sm:px-6 sm:py-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:content-center lg:gap-14 lg:px-10 lg:py-10"
            >
                <!-- Mission briefing -->
                <section
                    class="animate-hud-enter order-1 flex flex-col gap-4 lg:col-start-1 lg:row-start-1 lg:gap-6"
                >
                    <p
                        class="inline-flex w-fit items-center gap-2.5 rounded-full border border-forest-500/20 bg-forest-500/[0.06] py-1 pr-3.5 pl-1.5 font-mono text-[10px] tracking-[0.24em] text-forest-700 uppercase"
                    >
                        <span
                            class="flex size-5 items-center justify-center rounded-full bg-forest-500/10"
                        >
                            <KioskIcon name="sparkles" class="size-3" />
                        </span>
                        Check-in biometrik
                    </p>
                    <h1
                        class="max-w-xl text-[2.5rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-slate-900 sm:text-5xl lg:text-6xl xl:text-[4.25rem]"
                    >
                        Satu pindai,
                        <span
                            class="bg-gradient-to-r from-forest-600 via-forest-700 to-lime-700 bg-clip-text text-transparent"
                        >
                            antrean siap.
                        </span>
                    </h1>
                    <p
                        class="max-w-md text-[15px] leading-relaxed text-slate-500 sm:text-base"
                    >
                        Daftarkan wajah sekali saja. Kunjungan berikutnya cukup
                        satu pemindaian, dan nomor antrean terbit otomatis.
                    </p>
                </section>

                <section
                    class="animate-hud-enter order-3 flex flex-col gap-6 [animation-delay:100ms] lg:col-start-1 lg:row-start-2"
                >
                    <ol class="relative grid gap-1">
                        <li
                            v-for="(missionStep, index) in missionSteps"
                            :key="missionStep.code"
                            class="relative flex gap-4 rounded-2xl p-3 transition-colors duration-300"
                            :class="
                                index === missionIndex
                                    ? 'bg-white ring-1 ring-forest-500/20'
                                    : ''
                            "
                        >
                            <span
                                v-if="index < missionSteps.length - 1"
                                class="absolute top-14 bottom-[-0.5rem] left-[2.05rem] w-px"
                                :class="
                                    index < missionIndex
                                        ? 'bg-forest-500/50'
                                        : 'bg-slate-200/80'
                                "
                            />
                            <span
                                class="relative flex size-9 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-semibold transition-colors duration-300"
                                :class="
                                    index < missionIndex
                                        ? 'border-forest-500/40 bg-forest-500/10 text-forest-700'
                                        : index === missionIndex
                                          ? 'border-forest-500/60 bg-forest-500 text-white'
                                          : 'border-slate-200 bg-forest-50 text-slate-500'
                                "
                            >
                                <KioskIcon
                                    v-if="index < missionIndex"
                                    name="check"
                                    class="size-4"
                                />
                                <template v-else>{{
                                    missionStep.code
                                }}</template>
                            </span>
                            <div class="pt-0.5">
                                <p
                                    class="text-sm font-semibold"
                                    :class="
                                        index <= missionIndex
                                            ? 'text-slate-900'
                                            : 'text-slate-500'
                                    "
                                >
                                    {{ missionStep.label }}
                                </p>
                                <p class="mt-0.5 text-sm text-slate-500">
                                    {{ missionStep.description }}
                                </p>
                            </div>
                        </li>
                    </ol>

                    <div
                        class="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-forest-50/80 p-4 text-sm text-slate-500"
                    >
                        <KioskIcon
                            name="shield-check"
                            class="mt-0.5 size-5 text-forest-600"
                        />
                        <p>
                            Data wajah disimpan terenkripsi dan hanya dipakai
                            untuk keperluan check-in di gedung ini.
                        </p>
                    </div>
                </section>

                <!-- Check-in console -->
                <section
                    class="relative order-2 lg:col-start-2 lg:row-span-2 lg:row-start-1"
                >
                    <div
                        class="relative overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white/95 shadow-[0_40px_120px_-50px_rgba(37,82,56,0.35),0_1px_2px_rgba(15,23,42,0.04)]"
                        :aria-busy="busy"
                    >
                        <div
                            class="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-forest-500/60 to-transparent"
                        />
                        <KioskHudCorners />

                        <KioskLoadingOverlay
                            v-if="
                                busy &&
                                !capturing &&
                                (step === 'register' || step === 'checkin')
                            "
                            :message="message"
                        />

                        <!-- Console header -->
                        <div
                            class="flex items-center justify-between gap-4 border-b border-slate-200/80 px-5 py-4 sm:px-7"
                        >
                            <div class="flex items-center gap-3.5">
                                <span
                                    class="flex size-11 items-center justify-center rounded-xl border border-forest-500/20 bg-forest-500/[0.08] text-forest-700"
                                >
                                    <KioskIcon
                                        :name="stepIcons[step]"
                                        class="size-5"
                                    />
                                </span>
                                <div>
                                    <p
                                        class="font-mono text-[10px] tracking-[0.26em] text-slate-500 uppercase"
                                    >
                                        Tahap {{ missionIndex + 1 }} dari 3
                                    </p>
                                    <p
                                        class="text-lg font-semibold text-slate-900 sm:text-xl"
                                    >
                                        {{ stepTitles[step] }}
                                    </p>
                                </div>
                            </div>

                            <div
                                class="flex items-center gap-1.5"
                                aria-hidden="true"
                            >
                                <span
                                    v-for="index in 3"
                                    :key="index"
                                    class="h-1.5 rounded-full transition-all duration-500"
                                    :class="
                                        index - 1 < missionIndex
                                            ? 'w-6 bg-forest-500/60'
                                            : index - 1 === missionIndex
                                              ? 'w-10 bg-forest-500'
                                              : 'w-6 bg-slate-200/80'
                                    "
                                />
                            </div>
                        </div>

                        <div class="p-5 sm:p-7">
                            <!-- Welcome -->
                            <div
                                v-if="step === 'welcome'"
                                class="animate-hud-enter flex min-h-[300px] flex-col items-center justify-center gap-7 py-2 text-center sm:min-h-[380px]"
                            >
                                <button
                                    type="button"
                                    :disabled="busy"
                                    aria-label="Nyalakan kamera untuk memindai wajah"
                                    class="group relative flex size-40 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-forest-500/25 disabled:cursor-wait sm:size-44"
                                    @click="startCamera"
                                >
                                    <span
                                        class="animate-pulse-ring absolute inset-0 rounded-full border border-forest-500/40"
                                    />
                                    <span
                                        class="animate-orbit-slow absolute -inset-3 rounded-full border border-dashed border-forest-500/25"
                                    />
                                    <span
                                        class="animate-orbit-reverse absolute inset-2 rounded-full border-2 border-transparent border-t-forest-500/80 border-l-lime-600/40"
                                    />
                                    <span
                                        class="relative flex size-28 items-center justify-center rounded-full border border-forest-500/30 bg-[radial-gradient(circle_at_50%_30%,rgba(191,217,199,0.7),rgba(255,255,255,1)_72%)] text-forest-700 shadow-[0_0_60px_-12px_rgba(62,127,86,0.45)] transition-transform duration-300 group-hover:scale-105 group-active:scale-95 sm:size-32"
                                    >
                                        <KioskIcon
                                            name="scan-face"
                                            class="size-12 sm:size-14"
                                        />
                                    </span>
                                </button>

                                <div class="max-w-sm space-y-2">
                                    <p
                                        class="text-lg font-semibold text-slate-900 sm:text-xl"
                                    >
                                        Siap memulai pemindaian
                                    </p>
                                    <p class="text-sm text-slate-500">
                                        Tamu yang sudah terdaftar tidak perlu
                                        mengisi formulir lagi.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    :class="[primaryButton, 'w-full max-w-xs']"
                                    :disabled="busy"
                                    @click="startCamera"
                                >
                                    <KioskIcon
                                        :name="
                                            busy ? 'loader-circle' : 'camera'
                                        "
                                        class="size-5"
                                        :class="{ 'animate-spin': busy }"
                                    />
                                    Nyalakan kamera
                                    <kbd :class="primaryKbd">Enter ↵</kbd>
                                </button>

                                <p
                                    v-if="!modelsReady && !modelError"
                                    class="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                                >
                                    <KioskIcon
                                        name="loader-circle"
                                        class="size-3.5 animate-spin"
                                    />
                                    Menyiapkan sensor wajah
                                </p>
                            </div>

                            <!-- Camera / video panel -->
                            <div
                                v-if="showVideoPanel"
                                :class="
                                    cameraFullScreen
                                        ? 'fixed inset-0 z-50 flex flex-col bg-forest-50'
                                        : 'pointer-events-none fixed inset-0 -z-10 opacity-0'
                                "
                                :aria-hidden="!cameraFullScreen"
                            >
                                <div
                                    class="relative flex-1 overflow-hidden bg-forest-50"
                                >
                                    <video
                                        ref="video"
                                        muted
                                        playsinline
                                        class="h-full w-full scale-x-[-1] object-cover"
                                    />

                                    <!-- Vignette -->
                                    <div
                                        class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(15,23,42,0.35))]"
                                    />

                                    <!-- Full-screen top bar -->
                                    <div
                                        v-if="cameraFullScreen"
                                        class="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-white via-white/70 to-transparent px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10 sm:px-8"
                                    >
                                        <div
                                            class="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3.5 py-2 font-mono text-[10px] tracking-[0.18em] text-forest-800 uppercase"
                                        >
                                            <span
                                                class="size-2 rounded-full"
                                                :class="
                                                    isFaceLocked
                                                        ? 'bg-emerald-400'
                                                        : 'animate-signal-blink bg-forest-500'
                                                "
                                            />
                                            {{
                                                capturing
                                                    ? 'Mengambil sampel'
                                                    : isFaceLocked
                                                      ? 'Wajah terkunci'
                                                      : 'Memindai'
                                            }}
                                        </div>
                                        <button
                                            v-if="!capturing"
                                            type="button"
                                            :disabled="busy"
                                            class="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-4 text-sm font-medium text-slate-900 transition active:scale-95 disabled:opacity-50"
                                            @click="reset"
                                        >
                                            <KioskIcon
                                                name="x"
                                                class="size-4"
                                            />
                                            Batal
                                            <kbd :class="secondaryKbd">Esc</kbd>
                                        </button>
                                    </div>

                                    <!-- Reticle overlay -->
                                    <div
                                        class="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                                    >
                                        <div
                                            class="absolute inset-4 sm:inset-8"
                                        >
                                            <span
                                                class="absolute top-0 left-0 size-10 rounded-tl-xl border-t-2 border-l-2 transition-colors duration-300"
                                                :class="bracketClass"
                                            />
                                            <span
                                                class="absolute top-0 right-0 size-10 rounded-tr-xl border-t-2 border-r-2 transition-colors duration-300"
                                                :class="bracketClass"
                                            />
                                            <span
                                                class="absolute bottom-0 left-0 size-10 rounded-bl-xl border-b-2 border-l-2 transition-colors duration-300"
                                                :class="bracketClass"
                                            />
                                            <span
                                                class="absolute right-0 bottom-0 size-10 rounded-br-xl border-r-2 border-b-2 transition-colors duration-300"
                                                :class="bracketClass"
                                            />
                                        </div>

                                        <!-- Scan sweep (transform only) -->
                                        <div
                                            v-if="
                                                step === 'camera' &&
                                                cameraReady &&
                                                !isFaceLocked &&
                                                !busy
                                            "
                                            class="animate-scan-sweep absolute inset-x-8 top-[10%] h-full will-change-transform"
                                        >
                                            <div
                                                class="h-0.5 bg-gradient-to-r from-transparent via-forest-500 to-transparent shadow-[0_0_16px_2px_rgba(95,155,116,0.55)]"
                                            />
                                        </div>

                                        <div
                                            v-if="cameraFullScreen"
                                            class="-mt-8 flex items-center justify-center"
                                        >
                                            <svg
                                                viewBox="0 0 260 260"
                                                class="size-[min(62vh,86vw)]"
                                                aria-hidden="true"
                                            >
                                                <circle
                                                    cx="130"
                                                    cy="130"
                                                    r="122"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="1"
                                                    stroke-dasharray="2 6"
                                                    style="
                                                        transform-origin: 130px
                                                            130px;
                                                    "
                                                    class="animate-orbit-slow transition-colors duration-300"
                                                    :class="
                                                        isFaceLocked
                                                            ? 'text-emerald-500/60'
                                                            : 'text-forest-600/40'
                                                    "
                                                />
                                                <circle
                                                    cx="130"
                                                    cy="130"
                                                    :r="ORBIT_LOCK_RADIUS"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="2"
                                                    :class="
                                                        isFaceLocked
                                                            ? 'text-emerald-500/20'
                                                            : 'text-slate-900/10'
                                                    "
                                                />
                                                <circle
                                                    cx="130"
                                                    cy="130"
                                                    :r="ORBIT_LOCK_RADIUS"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="3"
                                                    stroke-linecap="round"
                                                    :stroke-dasharray="
                                                        ORBIT_LOCK_CIRCUMFERENCE
                                                    "
                                                    :stroke-dashoffset="
                                                        lockStrokeOffset
                                                    "
                                                    transform="rotate(-90 130 130)"
                                                    class="text-emerald-600 transition-[stroke-dashoffset] duration-200"
                                                />
                                                <ellipse
                                                    cx="130"
                                                    cy="122"
                                                    rx="56"
                                                    ry="72"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="1.5"
                                                    stroke-dasharray="6 6"
                                                    class="transition-colors duration-300"
                                                    :class="
                                                        isFaceLocked
                                                            ? 'text-emerald-700'
                                                            : 'text-forest-700/70'
                                                    "
                                                />
                                                <g
                                                    stroke="currentColor"
                                                    stroke-width="2"
                                                    class="text-forest-600/60"
                                                >
                                                    <line
                                                        x1="130"
                                                        y1="2"
                                                        x2="130"
                                                        y2="16"
                                                    />
                                                    <line
                                                        x1="130"
                                                        y1="244"
                                                        x2="130"
                                                        y2="258"
                                                    />
                                                    <line
                                                        x1="2"
                                                        y1="130"
                                                        x2="16"
                                                        y2="130"
                                                    />
                                                    <line
                                                        x1="244"
                                                        y1="130"
                                                        x2="258"
                                                        y2="130"
                                                    />
                                                </g>
                                            </svg>
                                        </div>
                                    </div>

                                    <!-- Camera starting -->
                                    <div
                                        v-if="!cameraReady"
                                        class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/95"
                                    >
                                        <KioskIcon
                                            name="loader-circle"
                                            class="size-8 animate-spin text-forest-600"
                                        />
                                        <p
                                            class="font-mono text-xs tracking-[0.2em] text-forest-800 uppercase"
                                        >
                                            Mengaktifkan kamera
                                        </p>
                                    </div>

                                    <!-- Verifying -->
                                    <div
                                        v-if="busy && step === 'camera'"
                                        class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-white/85"
                                    >
                                        <span
                                            class="relative flex size-16 items-center justify-center"
                                        >
                                            <span
                                                class="animate-orbit-reverse absolute inset-0 rounded-full border-2 border-emerald-500/15 border-t-emerald-500"
                                            />
                                            <KioskIcon
                                                name="scan-face"
                                                class="size-6 text-emerald-700"
                                            />
                                        </span>
                                        <p
                                            class="font-mono text-xs tracking-[0.2em] text-emerald-800 uppercase"
                                        >
                                            Memverifikasi wajah
                                        </p>
                                    </div>

                                    <!-- Full-screen bottom HUD -->
                                    <div
                                        v-if="cameraFullScreen"
                                        class="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 bg-gradient-to-t from-white via-white/90 to-transparent px-4 pt-14 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
                                    >
                                        <div
                                            class="w-full max-w-xl rounded-2xl border border-slate-200 bg-white/95 p-4"
                                        >
                                            <div
                                                v-if="!capturing"
                                                class="flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-slate-500 uppercase"
                                            >
                                                <span>Kunci wajah</span>
                                                <span class="tabular-nums">
                                                    {{ holdPercent }}%
                                                </span>
                                            </div>
                                            <div
                                                v-if="!capturing"
                                                class="mt-2 h-1 overflow-hidden rounded-full bg-slate-200/80"
                                                role="progressbar"
                                                aria-valuemin="0"
                                                aria-valuemax="100"
                                                :aria-valuenow="holdPercent"
                                            >
                                                <div
                                                    class="h-full w-full origin-left rounded-full bg-gradient-to-r from-forest-500 to-emerald-500 transition-transform duration-200"
                                                    :style="{
                                                        transform: `scaleX(${holdProgress})`,
                                                    }"
                                                />
                                            </div>
                                            <p
                                                class="mt-3 text-center text-base font-medium text-slate-900"
                                            >
                                                {{ message }}
                                            </p>
                                            <p
                                                v-if="
                                                    !modelsReady && !modelError
                                                "
                                                class="mt-1.5 text-center font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                                            >
                                                Menyiapkan sensor wajah...
                                            </p>
                                        </div>

                                        <div
                                            v-if="
                                                formError ||
                                                cameraError ||
                                                modelError
                                            "
                                            class="flex w-full max-w-xl gap-3 rounded-2xl border border-rose-200 bg-rose-50/95 px-4 py-3 text-sm text-rose-800"
                                        >
                                            <KioskIcon
                                                name="triangle-alert"
                                                class="mt-0.5 size-4 text-rose-600"
                                            />
                                            <div class="grid gap-1">
                                                <p v-if="formError">
                                                    {{ formError }}
                                                </p>
                                                <p v-if="cameraError">
                                                    {{ cameraError }}
                                                </p>
                                                <p v-if="modelError">
                                                    {{ modelError }}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <canvas ref="canvas" class="hidden" />
                            </div>

                            <!-- Returning visitor -->
                            <form
                                v-if="step === 'checkin' && matched"
                                ref="checkInForm"
                                class="animate-hud-enter grid gap-4"
                                @keydown="handleFormEnter"
                                @submit.prevent="submitCheckIn"
                            >
                                <div
                                    class="flex items-center gap-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4"
                                >
                                    <span
                                        class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 font-mono text-base font-semibold text-emerald-700"
                                    >
                                        {{ visitorInitials || '?' }}
                                    </span>
                                    <div class="min-w-0 flex-1">
                                        <p
                                            class="font-mono text-[10px] tracking-[0.22em] text-emerald-600 uppercase"
                                        >
                                            Identitas terverifikasi
                                        </p>
                                        <p
                                            class="mt-0.5 truncate text-lg font-semibold text-slate-900"
                                        >
                                            {{ matched.name }}
                                        </p>
                                        <p
                                            class="truncate text-sm text-slate-500"
                                        >
                                            {{ matched.origin
                                            }}<template
                                                v-if="
                                                    matched.visits_this_year !==
                                                    undefined
                                                "
                                            >
                                                ·
                                                {{ matched.visits_this_year }}
                                                kunjungan tahun ini
                                            </template>
                                        </p>
                                    </div>
                                    <KioskIcon
                                        name="shield-check"
                                        class="size-6 text-emerald-600"
                                    />
                                </div>

                                <div class="grid gap-4 sm:grid-cols-2">
                                    <KioskField label="Keperluan kunjungan">
                                        <input
                                            v-model="checkInPurpose"
                                            required
                                            :class="fieldClass"
                                            placeholder="Contoh: Koordinasi program"
                                        />
                                    </KioskField>

                                    <KioskField label="Department tujuan">
                                        <select
                                            v-model="checkInDepartment"
                                            required
                                            :class="fieldClass"
                                        >
                                            <option
                                                value=""
                                                class="bg-white text-slate-500"
                                            >
                                                Pilih department
                                            </option>
                                            <option
                                                v-for="department in departments"
                                                :key="department.id"
                                                :value="String(department.id)"
                                                class="bg-white text-slate-800"
                                            >
                                                {{ department.name }}
                                            </option>
                                        </select>
                                    </KioskField>
                                </div>

                                <div
                                    class="flex flex-col gap-3 pt-1 sm:flex-row"
                                >
                                    <button
                                        type="submit"
                                        :class="[primaryButton, 'flex-1']"
                                        :disabled="busy"
                                    >
                                        <KioskIcon
                                            :name="
                                                busy ? 'loader-circle' : 'check'
                                            "
                                            class="size-5"
                                            :class="{ 'animate-spin': busy }"
                                        />
                                        Ambil nomor antrean
                                        <kbd :class="primaryKbd">Enter ↵</kbd>
                                    </button>
                                    <button
                                        type="button"
                                        :class="secondaryButton"
                                        :disabled="busy"
                                        @click="reset"
                                    >
                                        Batal
                                        <kbd :class="secondaryKbd">Esc</kbd>
                                    </button>
                                </div>
                            </form>

                            <!-- New visitor -->
                            <form
                                v-if="step === 'register'"
                                ref="registerForm"
                                class="animate-hud-enter grid gap-4"
                                @keydown="handleFormEnter"
                                @submit.prevent="submitRegistration"
                            >
                                <div
                                    class="flex gap-3 rounded-xl border border-forest-500/15 bg-forest-500/[0.05] px-4 py-3 text-sm leading-relaxed text-slate-600"
                                >
                                    <KioskIcon
                                        name="sparkles"
                                        class="mt-0.5 size-4 text-forest-600"
                                    />
                                    <p>
                                        Wajah belum terdaftar. Isi data sekali
                                        ini saja. Saat menyimpan, kamera tampil
                                        lagi untuk mengambil tiga sampel wajah.
                                    </p>
                                </div>

                                <div class="grid gap-4 sm:grid-cols-2">
                                    <KioskField label="Nama lengkap">
                                        <input
                                            v-model="registration.name"
                                            required
                                            autocomplete="name"
                                            :class="fieldClass"
                                        />
                                    </KioskField>
                                    <KioskField label="Nomor WhatsApp">
                                        <input
                                            v-model="registration.phone"
                                            required
                                            inputmode="tel"
                                            autocomplete="tel"
                                            :class="fieldClass"
                                        />
                                    </KioskField>
                                    <KioskField label="Instansi / asal">
                                        <input
                                            v-model="registration.origin"
                                            required
                                            autocomplete="organization"
                                            :class="fieldClass"
                                        />
                                    </KioskField>
                                    <KioskField label="Email (opsional)">
                                        <input
                                            v-model="registration.email"
                                            type="email"
                                            autocomplete="email"
                                            :class="fieldClass"
                                        />
                                    </KioskField>
                                </div>

                                <KioskField label="Alamat (opsional)">
                                    <input
                                        v-model="registration.address"
                                        autocomplete="street-address"
                                        :class="fieldClass"
                                    />
                                </KioskField>

                                <div class="grid gap-4 sm:grid-cols-2">
                                    <KioskField label="Keperluan kunjungan">
                                        <input
                                            v-model="registration.purpose"
                                            required
                                            :class="fieldClass"
                                        />
                                    </KioskField>
                                    <KioskField label="Department tujuan">
                                        <select
                                            v-model="registration.department_id"
                                            required
                                            :class="fieldClass"
                                        >
                                            <option
                                                value=""
                                                class="bg-white text-slate-500"
                                            >
                                                Pilih department
                                            </option>
                                            <option
                                                v-for="department in departments"
                                                :key="department.id"
                                                :value="String(department.id)"
                                                class="bg-white text-slate-800"
                                            >
                                                {{ department.name }}
                                            </option>
                                        </select>
                                    </KioskField>
                                </div>

                                <KioskField label="Catatan (opsional)">
                                    <textarea
                                        v-model="registration.notes"
                                        :class="[
                                            fieldClass,
                                            'min-h-20 resize-y py-3',
                                        ]"
                                    />
                                </KioskField>

                                <label
                                    class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-forest-50 p-4 text-sm text-slate-600 transition-colors hover:border-forest-500/30 has-[:checked]:border-forest-500/40 has-[:checked]:bg-forest-500/[0.06]"
                                >
                                    <input
                                        v-model="registration.consent"
                                        type="checkbox"
                                        class="mt-0.5 size-5 shrink-0 accent-forest-600"
                                    />
                                    <span>
                                        Saya setuju data wajah dan kunjungan
                                        saya disimpan untuk keperluan buku tamu.
                                    </span>
                                </label>

                                <div
                                    class="flex flex-col gap-3 pt-1 sm:flex-row"
                                >
                                    <button
                                        type="submit"
                                        :class="[primaryButton, 'flex-1']"
                                        :disabled="busy"
                                    >
                                        <KioskIcon
                                            :name="
                                                busy
                                                    ? 'loader-circle'
                                                    : 'scan-face'
                                            "
                                            class="size-5"
                                            :class="{ 'animate-spin': busy }"
                                        />
                                        Daftar &amp; check-in
                                        <kbd :class="primaryKbd">Enter ↵</kbd>
                                    </button>
                                    <button
                                        type="button"
                                        :class="secondaryButton"
                                        :disabled="busy"
                                        @click="reset"
                                    >
                                        Batal
                                        <kbd :class="secondaryKbd">Esc</kbd>
                                    </button>
                                </div>
                            </form>

                            <!-- Ticket -->
                            <div
                                v-if="step === 'ticket' && ticket"
                                class="animate-hud-enter flex min-h-[360px] flex-col items-center justify-center gap-5 py-2 text-center"
                            >
                                <span
                                    class="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 font-mono text-[10px] tracking-[0.22em] text-emerald-700 uppercase"
                                >
                                    <KioskIcon name="check" class="size-3.5" />
                                    Check-in berhasil
                                </span>

                                <div
                                    class="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-forest-50"
                                >
                                    <div
                                        class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-forest-500 via-forest-600 to-lime-700"
                                    />
                                    <div class="px-6 pt-8 pb-6">
                                        <p
                                            class="font-mono text-[10px] tracking-[0.28em] text-slate-500 uppercase"
                                        >
                                            Nomor antrean
                                        </p>
                                        <p
                                            class="mt-2 bg-gradient-to-b from-slate-900 to-forest-700 bg-clip-text font-mono text-7xl leading-none font-bold tracking-[-0.04em] text-transparent tabular-nums sm:text-8xl"
                                        >
                                            {{ ticket.visit.queue_label }}
                                        </p>
                                    </div>

                                    <!-- Tear line -->
                                    <div class="relative flex items-center">
                                        <span
                                            class="absolute -left-3 size-6 rounded-full border border-slate-200 bg-white"
                                        />
                                        <span
                                            class="mx-5 h-px flex-1 border-t border-dashed border-slate-200"
                                        />
                                        <span
                                            class="absolute -right-3 size-6 rounded-full border border-slate-200 bg-white"
                                        />
                                    </div>

                                    <div
                                        class="grid grid-cols-2 gap-4 px-6 pt-5 pb-6 text-left"
                                    >
                                        <div class="min-w-0">
                                            <p
                                                class="font-mono text-[10px] tracking-[0.2em] text-slate-500 uppercase"
                                            >
                                                Tujuan
                                            </p>
                                            <p
                                                class="mt-1 truncate font-semibold text-slate-900"
                                            >
                                                {{
                                                    ticket.visit.department
                                                        ?.name ?? '-'
                                                }}
                                            </p>
                                        </div>
                                        <div class="min-w-0">
                                            <p
                                                class="font-mono text-[10px] tracking-[0.2em] text-slate-500 uppercase"
                                            >
                                                Tamu
                                            </p>
                                            <p
                                                class="mt-1 truncate font-semibold text-slate-900"
                                            >
                                                {{
                                                    ticket.visit.visitor
                                                        ?.name ?? '-'
                                                }}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <p class="max-w-sm text-sm text-slate-500">
                                    Perhatikan layar ruang tunggu. Nomor Anda
                                    akan segera dipanggil.
                                </p>

                                <div
                                    v-if="
                                        ticket.print === 'idle' ||
                                        ticket.print === 'error'
                                    "
                                    class="grid w-full max-w-md gap-3 sm:grid-cols-[1fr_auto]"
                                >
                                    <p
                                        v-if="ticket.print === 'error'"
                                        class="flex items-center justify-center gap-2 text-sm text-rose-600 sm:col-span-2"
                                    >
                                        <KioskIcon
                                            name="triangle-alert"
                                            class="size-4"
                                        />
                                        {{ ticket.error }}
                                    </p>
                                    <button
                                        type="button"
                                        :class="primaryButton"
                                        @click="requestPrint"
                                    >
                                        <KioskIcon
                                            name="printer"
                                            class="size-5"
                                        />
                                        Cetak struk
                                        <kbd :class="primaryKbd">Enter ↵</kbd>
                                    </button>
                                    <button
                                        type="button"
                                        :class="secondaryButton"
                                        @click="declinePrint"
                                    >
                                        Tidak perlu cetak
                                        <kbd :class="secondaryKbd">Esc</kbd>
                                    </button>
                                </div>
                                <p
                                    v-if="ticket.print === 'printing'"
                                    class="flex items-center gap-2 text-sm text-forest-700"
                                >
                                    <KioskIcon
                                        name="loader-circle"
                                        class="size-4 animate-spin"
                                    />
                                    Mengirim ke printer...
                                </p>
                                <p
                                    v-if="ticket.print === 'queued'"
                                    class="flex items-center gap-2 font-medium text-emerald-600"
                                >
                                    <KioskIcon name="printer" class="size-5" />
                                    Struk sedang dicetak. Silakan ambil di
                                    printer.
                                </p>
                                <p
                                    v-if="ticket.print === 'declined'"
                                    class="text-sm text-slate-500"
                                >
                                    Terima kasih atas kunjungan Anda.
                                </p>

                                <KioskReturnCountdown
                                    v-if="ticket.print !== 'declined'"
                                    :key="ticket.print"
                                    :duration-ms="
                                        ticketReturnDelay(ticket.print)
                                    "
                                />
                            </div>

                            <!-- Active visit -->
                            <div
                                v-if="step === 'active' && matched"
                                class="animate-hud-enter flex min-h-[340px] flex-col items-center justify-center gap-5 py-4 text-center"
                            >
                                <span
                                    class="flex size-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700"
                                >
                                    <KioskIcon name="clock-3" class="size-7" />
                                </span>
                                <div>
                                    <p
                                        class="text-xl font-semibold text-slate-900"
                                    >
                                        {{ matched.name }}
                                    </p>
                                    <p
                                        class="mt-2 max-w-sm text-sm text-slate-500"
                                    >
                                        Anda masih memiliki kunjungan aktif.
                                        Selesaikan kunjungan tersebut sebelum
                                        check-in lagi.
                                    </p>
                                </div>
                                <div class="grid w-full max-w-sm gap-3">
                                    <button
                                        v-if="matched.statusUrl"
                                        type="button"
                                        :class="primaryButton"
                                        @click="viewActiveVisitStatus"
                                    >
                                        Lihat status kunjungan
                                        <kbd :class="primaryKbd">Enter ↵</kbd>
                                    </button>
                                    <button
                                        type="button"
                                        :class="secondaryButton"
                                        @click="reset"
                                    >
                                        <KioskIcon
                                            name="arrow-left"
                                            class="size-4"
                                        />
                                        Kembali
                                        <kbd :class="secondaryKbd">Esc</kbd>
                                    </button>
                                </div>
                            </div>

                            <!-- Errors -->
                            <div
                                v-if="formError"
                                :class="step === 'camera' ? 'hidden' : 'flex'"
                                class="mt-4 gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                                role="alert"
                            >
                                <KioskIcon
                                    name="triangle-alert"
                                    class="mt-0.5 size-4 text-rose-600"
                                />
                                <p>{{ formError }}</p>
                            </div>

                            <div
                                v-if="cameraError || modelError"
                                :class="step === 'camera' ? 'hidden' : 'flex'"
                                class="mt-4 gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                                role="alert"
                            >
                                <KioskIcon
                                    name="triangle-alert"
                                    class="mt-0.5 size-4 text-rose-600"
                                />
                                <div class="grid gap-2">
                                    <div v-if="cameraError">
                                        <p>{{ cameraError }}</p>
                                        <p
                                            class="mt-1 text-xs text-rose-700/70"
                                        >
                                            Gunakan localhost atau HTTPS, lalu
                                            izinkan akses kamera.
                                        </p>
                                    </div>
                                    <p v-if="modelError">{{ modelError }}</p>
                                </div>
                            </div>
                        </div>

                        <!-- Console footer -->
                        <div
                            class="flex items-center justify-between gap-4 border-t border-slate-200/80 px-5 py-3.5 font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase sm:px-7"
                        >
                            <span class="inline-flex items-center gap-2">
                                <KioskIcon
                                    name="lock-keyhole"
                                    class="size-3.5"
                                />
                                Privasi terjaga
                            </span>
                            <span
                                class="inline-flex items-center gap-2 normal-case"
                            >
                                <template v-if="keyboardHint">
                                    <kbd :class="secondaryKbd">Enter ↵</kbd>
                                    {{ keyboardHint.enter }}
                                    <template v-if="keyboardHint.escape">
                                        <kbd :class="secondaryKbd">Esc</kbd>
                                        {{ keyboardHint.escape }}
                                    </template>
                                </template>
                            </span>
                        </div>
                    </div>
                </section>
            </main>

            <KioskScreensaver
                v-if="screensaver"
                :advertisements="screensaverAds"
                :institution="institution"
                @dismiss="screensaver = false"
            />
        </div>
    </template>
</template>
