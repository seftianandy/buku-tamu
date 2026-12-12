<!--
    Full-screen idle screensaver. Cycles through the active waiting-room
    advertisements (images for their duration, videos until they end) and
    falls back to a calm space scene when none are configured.
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KioskClock from '@/components/kiosk/KioskClock.vue';
import KioskIcon from '@/components/kiosk/KioskIcon.vue';
import KioskSpaceBackdrop from '@/components/kiosk/KioskSpaceBackdrop.vue';
import type { DisplayAdvertisement } from '@/types';

const props = defineProps<{
    advertisements: DisplayAdvertisement[];
    institution: string;
}>();

const emit = defineEmits<{ dismiss: [] }>();

const index = ref(0);
const current = computed(() => {
    const count = props.advertisements.length;

    return count > 0 ? props.advertisements[index.value % count] : null;
});

function next(): void {
    index.value++;
}

watch(
    current,
    (advertisement, _previous, onCleanup) => {
        if (
            !advertisement ||
            advertisement.type === 'video' ||
            props.advertisements.length < 2
        ) {
            return;
        }

        const timer = window.setTimeout(
            next,
            advertisement.duration_seconds * 1_000,
        );

        onCleanup(() => window.clearTimeout(timer));
    },
    { immediate: true },
);

/**
 * The first key, click or touch only wakes the kiosk: it is swallowed in the
 * capture phase so the same Enter cannot also start the camera.
 */
function wake(event: Event): void {
    event.preventDefault();
    event.stopImmediatePropagation();

    if (event.type === 'pointerdown') {
        swallowNextClick();
    }

    emit('dismiss');
}

/** A tap also fires a click after the overlay is gone; keep it from landing on the page. */
function swallowNextClick(): void {
    const block = (event: Event): void => {
        event.preventDefault();
        event.stopImmediatePropagation();
    };

    window.addEventListener('click', block, { capture: true, once: true });
    window.setTimeout(
        () => window.removeEventListener('click', block, { capture: true }),
        600,
    );
}

const WAKE_EVENTS = ['keydown', 'pointerdown'] as const;

onMounted(() => {
    WAKE_EVENTS.forEach((event) =>
        window.addEventListener(event, wake, { capture: true }),
    );
});

onBeforeUnmount(() => {
    WAKE_EVENTS.forEach((event) =>
        window.removeEventListener(event, wake, { capture: true }),
    );
});
</script>

<template>
    <div
        class="fixed inset-0 z-[100] cursor-none overflow-hidden bg-black text-slate-800 select-none"
        role="dialog"
        aria-label="Screensaver. Tekan Enter atau sentuh layar untuk memulai."
    >
        <template v-if="current">
            <img
                v-if="current.type === 'image'"
                :key="`${current.id}-${index}`"
                :src="current.url"
                :alt="current.title"
                class="animate-hud-enter h-full w-full object-cover"
            />
            <video
                v-else
                :key="`${current.id}-${index}`"
                :src="current.url"
                class="h-full w-full object-cover"
                autoplay
                muted
                playsinline
                :loop="advertisements.length < 2"
                @ended="next"
                @error="next"
            />
        </template>

        <div
            v-else
            class="relative flex h-full flex-col items-center justify-center gap-6 text-center"
        >
            <KioskSpaceBackdrop />
            <span
                class="relative flex size-28 items-center justify-center rounded-full border border-forest-500/30 bg-[radial-gradient(circle_at_50%_30%,rgba(191,217,199,0.7),rgba(255,255,255,1)_72%)] text-forest-700 shadow-[0_0_80px_-12px_rgba(62,127,86,0.45)]"
            >
                <span
                    class="animate-orbit-slow absolute -inset-4 rounded-full border border-dashed border-forest-500/25"
                />
                <KioskIcon name="scan-face" class="size-12" />
            </span>
            <p
                class="relative font-mono text-xs tracking-[0.4em] text-forest-700 uppercase"
            >
                Selamat datang
            </p>
            <p
                class="relative max-w-4xl px-6 text-4xl font-semibold tracking-[-0.03em] text-balance text-slate-900 sm:text-6xl"
            >
                {{ institution }}
            </p>
            <KioskClock class="relative !text-center" />
        </div>

        <!-- Wake hint -->
        <div
            class="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t to-transparent px-6 pt-16 pb-[max(2rem,env(safe-area-inset-bottom))]"
            :class="current ? 'from-black/70' : 'from-transparent'"
        >
            <p
                class="animate-signal-blink inline-flex items-center gap-3 rounded-full border border-slate-200 bg-white/90 px-5 py-2.5 text-sm font-medium text-slate-800 sm:text-base"
            >
                Tekan
                <kbd
                    class="rounded-md border border-slate-300 bg-slate-200/80 px-2 py-0.5 font-mono text-xs"
                    >Enter ↵</kbd
                >
                atau sentuh layar untuk memulai
            </p>
        </div>
    </div>
</template>
