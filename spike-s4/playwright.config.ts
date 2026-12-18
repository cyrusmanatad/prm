import { defineConfig, devices } from "@playwright/test";
import path from "path";

const baseURL = "http://localhost:4173";

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    workers: 1,
    reporter: [["list"]],
    use: {
        baseURL,
        trace: "on-first-retry",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    webServer: {
        command: "pnpm --filter @weavdash/prm preview --port 4173",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        cwd: path.join(__dirname, "."),
        timeout: 30_000,
    },
});
