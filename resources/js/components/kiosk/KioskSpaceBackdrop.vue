<!--
    Static light "orbital lab" backdrop. Glows are radial gradients instead of
    blur filters, and only one orbit ring animates (transform only), so the
    layer is painted once and never forces content above it to repaint.
-->
<template>
    <div
        class="pointer-events-none absolute inset-0 overflow-hidden bg-forest-50"
        aria-hidden="true"
    >
        <!-- Soft sky light -->
        <div
            class="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_80%_-10%,rgba(147,190,162,0.35),transparent_62%),radial-gradient(ellipse_55%_45%_at_-5%_105%,rgba(214,211,160,0.3),transparent_60%),radial-gradient(ellipse_40%_35%_at_30%_30%,rgba(191,217,199,0.25),transparent_70%)]"
        />

        <!-- Dot matrix: prime-sized tiles so the dots never line up into a grid -->
        <div
            class="absolute inset-0 bg-[radial-gradient(circle,rgba(100,116,139,0.35)_0.8px,transparent_1.2px)] [background-size:97px_97px] [background-position:13px_29px] opacity-60"
        />
        <div
            class="absolute inset-0 bg-[radial-gradient(circle,rgba(62,127,86,0.45)_1px,transparent_1.6px)] [background-size:151px_151px] [background-position:61px_7px] opacity-50"
        />

        <!-- Telemetry grid, faded towards the edges -->
        <div
            class="absolute inset-0 bg-[linear-gradient(rgba(37,82,56,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(37,82,56,0.07)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_35%,black,transparent)] [background-size:72px_72px]"
        />

        <!-- Planet horizon -->
        <div
            class="absolute top-[82%] left-1/2 aspect-square w-[220vw] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_0%,#e0ede3_0%,#f2f7f3_30%,#ffffff_60%)] shadow-[0_-1px_0_rgba(62,127,86,0.35),0_-24px_90px_-10px_rgba(62,127,86,0.25)] sm:w-[160vw] lg:top-[86%] lg:w-[130vw]"
        />

        <!-- Orbit ring -->
        <div
            class="animate-orbit-slow absolute top-[42%] left-1/2 size-[1100px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-forest-600/[0.14] will-change-transform"
        />
    </div>
</template>
