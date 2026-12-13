import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig, lazyPlugins } from 'vite-plus';

const skipWayfinder = process.env.SKIP_WAYFINDER === 'true';
const usePolling = process.env.VITE_USE_POLLING === 'true';

// The kiosk is a Vue app: keep the React Compiler away from Vue SFCs (whose
// script blocks end in `lang.ts`) and Vue composables.
const vueKioskFiles = [
    /\.vue(?:$|\?)/,
    /resources\/js\/kiosk\.ts$/,
    /resources\/js\/lib\/face-scanner\.ts$/,
];

export default defineConfig({
    plugins: lazyPlugins(() => [
        laravel({
            input: [
                'resources/css/app.css',
                'resources/js/app.tsx',
                'resources/js/kiosk.ts',
            ],
            refresh: true,
            fonts: [
                bunny('Instrument Sans', {
                    weights: [400, 500, 600],
                }),
            ],
        }),
        inertia(),
        react(),
        vue({
            template: {
                transformAssetUrls: {
                    base: null,
                    includeAbsolute: false,
                },
            },
        }),
        babel({
            exclude: [/[\/\\]node_modules[\/\\]/, ...vueKioskFiles],
            presets: [reactCompilerPreset()],
        }),
        tailwindcss(),
        ...(skipWayfinder
            ? []
            : [
                  wayfinder({
                      formVariants: true,
                  }),
              ]),
    ]),
    // Pre-bundle everything the kiosk needs at startup. Otherwise Vite finds
    // the lazily imported face-api mid-load, re-optimizes and reloads, which
    // aborts in-flight module requests (Firefox: NS_ERROR_CORRUPTED_CONTENT).
    optimizeDeps: {
        include: ['vue', '@inertiajs/vue3', '@vladmandic/face-api'],
    },
    server: {
        host: '0.0.0.0',
        port: 5173,
        strictPort: true,
        cors: {
            origin: [
                /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/,
                /^https?:\/\/[^/]+\.test(:\d+)?$/,
            ],
        },
        hmr: {
            host: 'localhost',
            clientPort: 5173,
        },
        watch: {
            usePolling,
            interval: 300,
            ignored: [
                '**/.agents/**',
                '**/.claude/**',
                '**/.cursor/**',
                '**/.junie/**',
                '**/vendor/**',
            ],
        },
    },
    lint: {
        ignorePatterns: [
            'vendor/**',
            'node_modules/**',
            'public/**',
            'bootstrap/ssr/**',
            'tailwind.config.js',
            'resources/js/actions/**',
            'resources/js/components/ui/*',
            'resources/js/routes/**',
            'resources/js/wayfinder/**',
        ],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 80,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: [
            '.github/**',
            'composer.json',
            'resources/js/components/ui/*',
            'resources/views/mail/*',
        ],
        sortTailwindcss: {
            functions: ['clsx', 'cn', 'cva'],
            stylesheet: 'resources/css/app.css',
        },
    },
});
