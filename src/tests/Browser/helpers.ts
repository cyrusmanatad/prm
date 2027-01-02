import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page } from '@playwright/test';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
export function fixture(action: 'seed' | 'seed-unverified', email: string): { email: string };
export function fixture(action: 'seed-workspaces', email: string): { own: string; foreign: string };
export function fixture(action: 'verify' | 'reset', email: string): { url: string };
export function fixture(action: string, email: string): Record<string, string> {
    return JSON.parse(
        execFileSync(
            'docker',
            [
                'compose',
                '--env-file',
                'src/.env',
                '-p',
                process.env.COMPOSE_PROJECT_NAME ?? 'weavdash-m1',
                'exec',
                '-T',
                'app',
                'php',
                'tests/Browser/fixture.php',
                action,
                email,
            ],
            { cwd: repo, encoding: 'utf8' },
        ),
    );
}
export function changeRole(email: string, role: string): void {
    execFileSync(
        'docker',
        [
            'compose',
            '--env-file',
            'src/.env',
            '-p',
            process.env.COMPOSE_PROJECT_NAME ?? 'weavdash-m1',
            'run',
            '--rm',
            '-T',
            '--no-deps',
            'migrate',
            'php',
            'tests/Browser/role-fixture.php',
            email,
            role,
        ],
        { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
}
export async function login(page: Page, email: string, password = 'browser-password-123') {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/workspaces$/);
}
export async function mutate(page: Page, path: string, method: string, data: Record<string, unknown>): Promise<number> {
    return page.evaluate(
        async ({ path, method, data }) => {
            const csrf =
                document.cookie
                    .split('; ')
                    .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
                    ?.split('=')
                    .slice(1)
                    .join('=') ?? '';
            const response = await fetch(path, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(csrf),
                },
                body: JSON.stringify(data),
            });
            return response.status;
        },
        { path, method, data },
    );
}

// Fixtures use the same disposable image and stack as the browser, with no host mounts.
export function migrationFixture(script: string, ...args: string[]): string {
    const compose = ['compose', '--env-file', 'src/.env', '-p', process.env.COMPOSE_PROJECT_NAME ?? 'weavdash-m1'];
    const runtimePassword = execFileSync('docker', [...compose, 'exec', '-T', 'app', 'printenv', 'DB_PASSWORD'], {
        cwd: repo,
        encoding: 'utf8',
    }).trim();
    return execFileSync(
        'docker',
        [
            ...compose,
            'run',
            '--rm',
            '-T',
            '--no-deps',
            '-e',
            'BROWSER_RUNTIME_PASSWORD',
            'migrate',
            'php',
            `tests/Browser/${script}`,
            ...args,
        ],
        {
            cwd: repo,
            encoding: 'utf8',
            env: { ...process.env, BROWSER_RUNTIME_PASSWORD: runtimePassword },
        },
    );
}

/** A synthetic approved Brand workspace owned by an existing browser identity. Brand creation itself needs review. */
export function approvedBrand(email: string, name: string): string {
    return JSON.parse(migrationFixture('brand-fixture.php', email, name)).org;
}
/** Select an approved Brand workspace on the workspace screen and open its hub. */
export async function openBrandHub(page: Page, name: string): Promise<void> {
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.getByRole('link', { name: 'Open brand hub' }).click();
}

type Project = { project: { name: string } };
/** The mobile projects run each journey at phone widths; desktop projects keep the desktop widths. */
export const isMobile = (info: Project): boolean => info.project.name.includes('mobile');
export const baseWidth = (info: Project): number => (isMobile(info) ? 390 : 1440);
export const reviewWidths = (info: Project): number[] => (isMobile(info) ? [390, 320] : [1440, 1920]);
/**
 * Below 600px Leads is a Stage select and a list (UXR-12). Journeys about the kanban board itself run the
 * mobile project at tablet width, keeping touch emulation; the phone list has its own journey.
 */
export async function boardViewport(page: Page, info: Project): Promise<void> {
    if (isMobile(info)) await page.setViewportSize({ width: 768, height: 1024 });
}

/**
 * Visible controls in the main content that are smaller than the 44px touch target.
 * Links inside running text are exempt, and a checkbox or radio is measured with its label.
 */
export async function smallTouchTargets(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const found: string[] = [];
        const controls = document.querySelectorAll<HTMLElement>(
            'main a[href], main button, main input:not([type=hidden]), main select, main textarea, main [role=combobox], [role=dialog] button, [role=dialog] a[href]',
        );
        for (const control of controls) {
            if (!control.checkVisibility({ visibilityProperty: true }) || control.closest('.wd-sr-only')) continue;
            let box = control.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) continue;
            if (control instanceof HTMLInputElement && ['checkbox', 'radio'].includes(control.type)) {
                const label = control.closest('label') ?? document.querySelector(`label[for="${control.id}"]`);
                if (label) box = label.getBoundingClientRect();
            } else if (control.tagName === 'A' && getComputedStyle(control).display === 'inline') {
                const parent = control.parentElement;
                if (parent && (parent.textContent ?? '').trim() !== (control.textContent ?? '').trim()) continue;
            }
            if (box.height < 43.5 || box.width < 43.5) {
                const name = (control.getAttribute('aria-label') ?? control.textContent ?? '').trim().slice(0, 50);
                found.push(
                    `${control.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`,
                );
            }
        }
        return [...new Set(found)];
    });
}

/** Opens a tab on the /automation page, Follow-ups in the Partner portal (Approvals, Schedules, Email history or Preferences). */
export async function automationTab(page: Page, name: 'Approvals' | 'Schedules' | 'Email history' | 'Preferences') {
    await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}

/** Opens New schedule, picks its type and, when given, fills the schedule name. */
export async function newSchedule(
    page: Page,
    type: 'Weekly digest' | 'Reminder email' | 'Follow-up draft',
    name?: string,
): Promise<Locator> {
    await page.getByRole('button', { name: 'New schedule', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New schedule', exact: true });
    await dialog.getByRole('radio', { name: type, exact: true }).click();
    if (name) await dialog.getByLabel('Schedule name', { exact: true }).fill(name);
    return dialog;
}

/** Opens Write follow-up and fills it; the saved draft then opens in its drawer. */
export async function writeFollowUp(page: Page, lead: string, recipient: string, subject: string, message: string) {
    await page.getByRole('button', { name: 'Write follow-up', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Write a follow-up', exact: true });
    await dialog.getByRole('combobox', { name: 'Lead', exact: true }).click();
    await page.getByRole('option', { name: lead, exact: true }).click();
    await dialog.getByLabel('Recipient email', { exact: true }).fill(recipient);
    await dialog.getByLabel('Message subject', { exact: true }).fill(subject);
    await dialog.getByLabel('Message', { exact: true }).fill(message);
    await dialog.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const drawer = page.getByRole('dialog', { name: subject, exact: true });
    await expect(drawer).toBeVisible();
    return drawer;
}

/**
 * The portal tools navigation for an experience: the sidebar from 1024px, otherwise the labelled Menu drawer, which
 * this opens. Close an open drawer with Escape when the test stays on the page.
 */
export async function portalNavigation(page: Page, experience: 'Brand' | 'Partner' | 'Professional'): Promise<Locator> {
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    if ((page.viewportSize()?.width ?? 1280) < 1024) {
        await menu.click();
        const drawer = page.getByRole('dialog', { name: `${experience} menu` });
        await expect(drawer).toBeVisible();
        await settleAnimations(page);
        return drawer.getByRole('navigation', { name: `${experience} tools`, exact: true });
    }
    return page.getByRole('navigation', { name: `${experience} tools`, exact: true });
}

/** Opens a working tool from the portal navigation. */
export async function openPortalTool(
    page: Page,
    experience: 'Brand' | 'Partner' | 'Professional',
    name: string,
): Promise<void> {
    await (await portalNavigation(page, experience)).getByRole('link', { name, exact: true }).click();
}

/**
 * Waits for finite animations, such as a drawer fading in, so accessibility scans and measurements see the settled
 * page rather than a half-transparent frame. Scroll-driven animations never finish and are ignored.
 */
export async function settleAnimations(page: Page): Promise<void> {
    await page.evaluate(() =>
        Promise.all(
            document
                .getAnimations()
                .filter((animation) => animation.timeline === document.timeline)
                .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
                .map((animation) => animation.finished.catch(() => undefined)),
        ),
    );
}

/**
 * Reloads and waits until Inertia has written the reloaded page into browser history. Inertia encrypts the page and
 * calls `history.replaceState` asynchronously after load; a Back pressed before that write lands has its URL
 * overwritten with the reloaded one.
 */
export async function reloadAndSettleHistory(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const marked = window as unknown as { __inertiaHistoryWrites?: number };
        if (marked.__inertiaHistoryWrites !== undefined) return;
        marked.__inertiaHistoryWrites = 0;
        const replace = history.replaceState.bind(history);
        history.replaceState = (state, unused, url) => {
            if (state && typeof state === 'object' && 'page' in state) marked.__inertiaHistoryWrites! += 1;
            return replace(state, unused, url);
        };
    });
    await page.reload();
    await page.waitForFunction(
        () => ((window as unknown as { __inertiaHistoryWrites?: number }).__inertiaHistoryWrites ?? 0) > 0,
    );
}
