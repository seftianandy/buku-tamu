<script setup lang="ts">
import { kioskIcons } from '@/lib/kiosk-icons';
import type { KioskIconName } from '@/lib/kiosk-icons';

defineProps<{ name: KioskIconName }>();
</script>

<template>
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="shrink-0"
        aria-hidden="true"
    >
        <component
            :is="tag"
            v-for="([tag, attributes], index) in kioskIcons[name]"
            :key="index"
            v-bind="attributes"
        />
    </svg>
</template>
