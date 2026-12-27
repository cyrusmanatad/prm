import { defineConfig, devices } from '@playwright/test';

/** Another port lets a second checkout run its browser tests at the same time. */
const port = Number(process.env.PRM_TEST_PORT ?? 3101);
const baseURL = `http://localhost:${port}`;
const DESKTOP = { width: 1440, height: 900 };

export default defineConfig({
    testDir: 'e2e',
    forbidOnly: true,
    use: { baseURL },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: DESKTOP } },
        { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
        { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], viewport: DESKTOP } },
        { name: 'webkit-phone', use: devices['iPhone 14'] },
    ],
    webServer: [
        {
            // Builds first, so that the tests never run against an old or missing build.
            command: `pnpm build && pnpm exec vite preview --port ${port} --strictPort`,
            url: baseURL,
            reuseExistingServer: false,
        },
        {
            // For e2e/messages.spec.ts, which needs the sources.
            command: `pnpm exec vite --port ${port + 100} --strictPort`,
            url: `http://localhost:${port + 100}`,
            reuseExistingServer: false,
        },
    ],
});
