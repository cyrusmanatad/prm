import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Laravel answers below the address of the app, so that its cookies belong to the same origin, as behind the real web
 * server. `PRM_API_TARGET` names another server than the local stack.
 */
const proxy = { '/api/app': { target: process.env.PRM_API_TARGET ?? 'http://localhost:8000' } };

export default defineConfig({
    build: {
        // WebKit keeps a failed preload of a script and uses it again, even after a reload. So only the first page has
        // preloads, and a screen whose script failed once can still be opened.
        modulePreload: { resolveDependencies: (_file, scripts, { hostType }) => (hostType === 'html' ? scripts : []) },
    },
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
    test: { include: ['test/**/*.test.{ts,tsx}'] },
});
