import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3101';

export default defineConfig({
    testDir: 'e2e',
    forbidOnly: true,
    use: { baseURL },
    projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
    webServer: {
        // Builds first, so that the tests never run against an old or missing build.
        command: 'pnpm build && pnpm preview',
        url: baseURL,
        reuseExistingServer: false,
    },
});
