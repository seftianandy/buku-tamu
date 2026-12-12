import { createInertiaApp } from '@inertiajs/vue3';

declare global {
    interface Window {
        $RefreshReg$?: () => void;
        $RefreshSig$?: () => <T>(type: T) => T;
    }
}

/**
 * @vitejs/plugin-vue passes Vite's global oxc options, which have React Fast
 * Refresh enabled by @vitejs/plugin-react, to `<script lang="ts">` blocks. In
 * development those blocks then call these globals, so provide the same no-op
 * stubs as the React refresh preamble. Vue's own HMR is unaffected.
 */
window.$RefreshReg$ ??= () => {};
window.$RefreshSig$ ??= () => (type) => type;

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    progress: {
        color: '#22D3EE',
    },
});
