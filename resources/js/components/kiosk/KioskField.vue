<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<template>
    <label class="grid gap-1.5">
        <span
            class="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase"
        >
            {{ label }}
        </span>
        <slot />
    </label>
</template>
