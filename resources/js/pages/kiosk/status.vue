<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import KioskIcon from '@/components/kiosk/KioskIcon.vue';
import KioskSpaceBackdrop from '@/components/kiosk/KioskSpaceBackdrop.vue';
import { kiosk } from '@/routes';
import { data as statusData } from '@/routes/kiosk/status';
import type { Visit } from '@/types';

const props = defineProps<{
    visit: Visit;
    token: string;
}>();

const STATUS_POLL_INTERVAL_MS = 5_000;
const RETURN_SECONDS = 10;

const statusConfig = {
    waiting: {
        label: 'Menunggu antrean',
        note: 'Nomor Anda sudah tercatat. Petugas akan memanggil sesuai urutan.',
        className:
            'border border-amber-500/40 bg-amber-500/10 text-amber-600 shadow-[0_0_20px_rgba(245,158,11,0.15)]',
    },
    serving: {
        label: 'Sedang dilayani',
        note: 'Tamu sedang dilayani. Silakan menunggu arahan petugas.',
        className:
            'border border-forest-500/40 bg-forest-500/10 text-forest-700 shadow-[0_0_20px_rgba(62,127,86,0.15)]',
    },
    completed: {
        label: 'Kunjungan selesai',
        note: 'Terima kasih. Nomor antrean ini tidak berlaku lagi.',
        className:
            'border border-emerald-500/40 bg-emerald-500/10 text-emerald-600',
    },
    expired: {
        label: 'Nomor kedaluwarsa',
        note: 'Nomor antrean ini sudah tidak berlaku. Silakan check-in kembali.',
        className: 'border border-slate-200 bg-slate-200/80 text-slate-600',
    },
} as const;

const visit = ref<Visit>(props.visit);
const missing = ref(false);
const returnIn = ref(RETURN_SECONDS);
const status = computed(() => statusConfig[visit.value.status]);

let pollTimer: number | undefined;
let returnTimer: number | undefined;

function goHome(): void {
    router.visit(kiosk());
}

function formatTime(value: string | null): string {
    if (!value) {
        return '-';
    }

    return new Date(value).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

function handleMissing(): void {
    if (missing.value) {
        return;
    }

    missing.value = true;
    window.clearInterval(pollTimer);
    returnIn.value = RETURN_SECONDS;
    returnTimer = window.setInterval(() => {
        returnIn.value -= 1;

        if (returnIn.value <= 0) {
            window.clearInterval(returnTimer);
            goHome();
        }
    }, 1000);
}

async function refreshStatus(): Promise<void> {
    try {
        const response = await fetch(statusData.url({ token: props.token }), {
            headers: { Accept: 'application/json' },
        });

        if (response.status === 404) {
            handleMissing();

            return;
        }

        if (response.ok) {
            visit.value = (await response.json()) as Visit;
        }
    } catch {
        // Pertahankan status terakhir selama jaringan pulih.
    }
}

function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === 'Backspace') {
        event.preventDefault();
        goHome();
    }
}

onMounted(() => {
    window.addEventListener('keydown', handleKeydown);
    pollTimer = window.setInterval(
        () => void refreshStatus(),
        STATUS_POLL_INTERVAL_MS,
    );
});

onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeydown);
    window.clearInterval(pollTimer);
    window.clearInterval(returnTimer);
});
</script>

<template>
    <Head :title="`Antrean ${visit.queue_label}`" />

    <div
        class="relative flex min-h-dvh flex-col overflow-hidden text-slate-800"
    >
        <KioskSpaceBackdrop />

        <header class="relative z-10 border-b border-slate-200/80 bg-white/75">
            <div
                class="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6 md:px-10"
            >
                <div class="flex items-center gap-3">
                    <img
                        src="/logo.webp"
                        alt=""
                        class="size-11 rounded-xl object-contain"
                    />
                    <div>
                        <p
                            class="font-mono text-[11px] font-semibold tracking-[0.32em] text-forest-700 uppercase"
                        >
                            Buku Tamu
                        </p>
                        <p class="text-xs text-slate-500 sm:text-sm">
                            Status kunjungan
                        </p>
                    </div>
                </div>
                <Link
                    :href="kiosk()"
                    class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-forest-50 px-3.5 text-sm font-medium text-slate-600 transition hover:border-forest-500/40 hover:text-slate-900"
                >
                    <KioskIcon name="arrow-left" class="size-4" />
                    Kiosk
                </Link>
            </div>
        </header>

        <main
            class="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10"
        >
            <p
                class="font-mono text-xs tracking-[0.28em] text-forest-600 uppercase"
            >
                Nomor antrean Anda
            </p>

            <div
                v-if="missing"
                class="animate-hud-enter relative mt-6 w-full overflow-hidden rounded-[1.75rem] border border-amber-500/20 bg-white/95 p-8 text-center text-slate-800 shadow-[0_40px_120px_-50px_rgba(37,82,56,0.35),0_1px_2px_rgba(15,23,42,0.04)] md:p-10"
            >
                <div class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500" />
                <div class="mx-auto flex size-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-700">
                    <KioskIcon name="triangle-alert" class="size-7" />
                </div>
                <p class="mt-6 font-mono text-[11px] tracking-[0.3em] text-amber-600 uppercase">
                    Data tidak tersedia
                </p>
                <h1 class="mt-3 text-2xl font-semibold tracking-tight text-slate-900">Kunjungan tidak ditemukan</h1>
                <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-500">
                    Data kunjungan ini sudah tidak tersedia. Silakan kembali ke kiosk untuk check-in baru.
                </p>
                <div class="mt-8 flex flex-col items-center gap-3">
                    <Link
                        :href="kiosk()"
                        class="inline-flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-forest-500 to-forest-700 px-6 text-sm font-semibold text-white"
                    >
                        Kembali ke kiosk
                    </Link>
                    <p class="font-mono text-[10px] tracking-[0.16em] text-slate-500 uppercase">
                        Esc / Enter / Backspace kembali · otomatis {{ returnIn }} detik
                    </p>
                </div>
            </div>

            <div
                v-else
                class="animate-hud-enter relative mt-6 w-full overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white/95 p-6 text-slate-800 shadow-[0_40px_120px_-50px_rgba(37,82,56,0.35),0_1px_2px_rgba(15,23,42,0.04)] md:p-10"
            >
                <div
                    class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-forest-500 via-forest-600 to-lime-700"
                />

                <div
                    class="flex flex-col items-center border-b border-dashed border-slate-200 pb-8 text-center"
                >
                    <span
                        class="rounded-full px-4 py-1.5 font-mono text-[10px] tracking-[0.2em] uppercase"
                        :class="status.className"
                    >
                        {{ status.label }}
                    </span>
                    <p
                        class="mt-5 bg-gradient-to-b from-slate-900 to-forest-700 bg-clip-text font-mono text-6xl leading-none font-bold tracking-[-0.06em] text-transparent tabular-nums md:text-8xl"
                    >
                        {{ visit.queue_label }}
                    </p>
                    <p class="mt-4 max-w-md text-sm text-slate-500">
                        {{ status.note }}
                    </p>
                </div>

                <div class="grid gap-5 pt-6 sm:grid-cols-2">
                    <div>
                        <p
                            class="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                        >
                            Tamu
                        </p>
                        <p class="mt-1 text-lg font-semibold text-slate-900">
                            {{ visit.visitor?.name ?? '-' }}
                        </p>
                        <p class="text-sm text-slate-500">
                            {{ visit.visitor?.origin ?? '-' }}
                        </p>
                    </div>
                    <div>
                        <p
                            class="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                        >
                            Department
                        </p>
                        <p
                            class="mt-1 flex items-center gap-2 text-lg font-semibold text-slate-900"
                        >
                            <KioskIcon
                                name="building-2"
                                class="size-4 text-forest-600"
                            />
                            {{ visit.department?.name ?? '-' }}
                        </p>
                    </div>
                    <div>
                        <p
                            class="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                        >
                            Keperluan
                        </p>
                        <p class="mt-1 text-sm text-slate-700">
                            {{ visit.purpose }}
                        </p>
                    </div>
                    <div>
                        <p
                            class="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                        >
                            Check-in
                        </p>
                        <p
                            class="mt-1 flex items-center gap-2 text-sm text-slate-700"
                        >
                            <KioskIcon
                                name="clock-3"
                                class="size-4 text-forest-600"
                            />
                            {{ formatTime(visit.checked_in_at) }}
                        </p>
                    </div>
                </div>

                <p
                    class="mt-8 border-t border-dashed border-slate-200 pt-4 text-center font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
                >
                    Halaman ini diperbarui otomatis setiap 5 detik
                </p>
            </div>

            <p class="mt-6 text-center text-sm text-slate-500">
                Simpan halaman ini untuk memantau status kunjungan.
            </p>
        </main>
    </div>
</template>
