<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

/**
 * Shows how long until the kiosk returns to the start screen. The page owns the
 * actual reset timer; remount this component (via `key`) to restart it.
 */
const props = defineProps<{ durationMs: number }>();

const startedAt = Date.now();
const remainingMs = ref(props.durationMs);
let timer: number | undefined;

const seconds = computed(() =>
    Math.max(0, Math.ceil(remainingMs.value / 1_000)),
);
const progress = computed(() =>
    props.durationMs > 0 ? remainingMs.value / props.durationMs : 0,
);

onMounted(() => {
    timer = window.setInterval(() => {
        remainingMs.value = Math.max(
            0,
            props.durationMs - (Date.now() - startedAt),
        );
    }, 250);
});

onBeforeUnmount(() => window.clearInterval(timer));
</script>

<template>
    <div class="w-full max-w-sm" role="timer" aria-live="off">
        <div class="h-0.5 overflow-hidden rounded-full bg-slate-200/80">
            <div
                class="h-full w-full origin-left rounded-full bg-forest-500/70 transition-transform duration-300 ease-linear"
                :style="{ transform: `scaleX(${progress})` }"
            />
        </div>
        <p
            class="mt-2 text-center font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
        >
            Kembali ke layar awal dalam {{ seconds }} detik
        </p>
    </div>
</template>
