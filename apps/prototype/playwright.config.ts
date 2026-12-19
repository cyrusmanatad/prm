import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3111';

export default defineConfig({
    testDir: 'e2e',
    forbidOnly: true,
    use: { baseURL },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
        { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    ],
    webServer: {
        // Builds first, so that the tests never run against an old or missing build.
        command: 'pnpm build && pnpm preview',
        url: baseURL,
        reuseExistingServer: false,
    },
});
