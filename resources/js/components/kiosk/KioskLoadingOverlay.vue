<script setup lang="ts">
import KioskIcon from '@/components/kiosk/KioskIcon.vue';

defineProps<{ message: string }>();
</script>

<template>
    <div
        class="absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-white/95 p-6 text-center"
        role="status"
        aria-live="polite"
    >
        <span class="relative flex size-20 items-center justify-center">
            <span
                class="animate-orbit-reverse absolute inset-0 rounded-full border-2 border-forest-500/15 border-t-forest-500"
            />
            <span
                class="animate-orbit-slow absolute inset-2.5 rounded-full border border-dashed border-lime-600/30"
            />
            <KioskIcon name="scan-face" class="size-7 text-forest-700" />
        </span>
        <div>
            <p class="text-lg font-semibold text-slate-900">Sedang diproses</p>
            <p class="mt-1 text-sm text-slate-600">{{ message }}</p>
            <p
                class="mt-4 font-mono text-[10px] tracking-[0.22em] text-forest-600/80 uppercase"
            >
                Mohon tunggu, jangan tutup halaman
            </p>
        </div>
    </div>
</template>
