<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

/** Kept in its own component so the per-second tick re-renders only the clock. */
const now = ref(new Date());
let timer: number | undefined;

const time = computed(() =>
    now.value.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    }),
);
const date = computed(() =>
    now.value.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }),
);

onMounted(() => {
    timer = window.setInterval(() => {
        now.value = new Date();
    }, 1_000);
});

onBeforeUnmount(() => window.clearInterval(timer));
</script>

<template>
    <div class="text-right leading-tight">
        <p
            class="font-mono text-lg font-semibold tracking-tight text-slate-900 tabular-nums"
        >
            {{ time }}
        </p>
        <p
            class="text-[10px] tracking-[0.14em] text-slate-500 uppercase sm:text-[11px]"
        >
            {{ date }}
        </p>
    </div>
</template>
