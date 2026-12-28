import { test as base, type Request } from '@playwright/test';
import { recorded, type Recorded } from '../../test/support/recorded';

/** The name of a recorded answer, or a function that builds one. `null` never answers. */
export type Answer = string | ((request: Request) => Recorded | Promise<Recorded> | null);

export class FakeApi {
    /** `POST /pipeline {"brand_name":"Aster"}`, in the order of arrival. */
    readonly requests: Request[] = [];
    readonly unexpected: string[] = [];
    /** Set it when the test itself causes errors, to allow only those. */
    expectedErrors: RegExp | null = null;
    readonly #answers = new Map<string, Answer>([['GET /session/context', 'get-session-context/success']]);

    /** `route` is a method and a path below `/api/app`, such as `GET /pipeline/*`. The latest one that fits answers. */
    on(route: string, answer: Answer): void {
        this.#answers.delete(route);
        this.#answers.set(route, answer);
    }

    sent(route: string): Request[] {
        return this.requests.filter((request) => fits(route, nameOf(request)));
    }

    async answer(request: Request): Promise<Recorded | null> {
        this.requests.push(request);
        const name = nameOf(request);
        const answer = [...this.#answers].reverse().find(([route]) => fits(route, name))?.[1];
        if (answer === undefined) {
            this.unexpected.push(name);
            return recorded('get-pipeline/not-found');
        }
        const workspace = request.headers()['x-workspace-id'] ?? null;
        return typeof answer === 'string' ? recorded(answer, workspace) : answer(request);
    }
}

/** An answer that waits until `release` is called, for what happens while a request is running. */
export function held(answer: () => Recorded) {
    let release = () => {};
    const open = new Promise<void>((resolve) => (release = resolve));
    return { answer: () => open.then(answer), release: () => release() };
}

const nameOf = (request: Request) => `${request.method()} ${new URL(request.url()).pathname.replace('/api/app', '')}`;
const fits = (route: string, name: string) => new RegExp(`^${route.replaceAll('*', '[^/]+')}$`).test(name);

/**
 * WebKit says this when a page is left while it still asks. It cannot be a real refusal, because the address is that of
 * the page itself.
 */
const isLeftBehind = (text: string) => /\/localhost:\d+\/api\/app\/\S* due to access control checks\.$/.test(text);

/**
 * A menu of Radix opened, and the news of its size had to wait for the next frame. WebKit rarely says so on a slow
 * computer, and nothing is wrong. Chromium runs the same tests and may not say it, so a real loop is still found.
 */
const isLateSize = (text: string) => text === 'ResizeObserver loop completed with undelivered notifications.';

/**
 * Browser tests of screens without a server. Laravel's recorded answers stand in for it, so a screen is tested against
 * what the API really says. A request that no test prepared fails the test, and so does an error in the console.
 */
export const test = base.extend<{ api: FakeApi }>({
    api: [
        async ({ page, browserName }, use) => {
            const api = new FakeApi();
            const errors: string[] = [];
            page.on('pageerror', ({ message }) => {
                if (!isLeftBehind(message)) errors.push(message);
            });
            page.on('console', (message) => {
                // The browser itself reports every answer from 400 on.
                if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
                    errors.push(message.text());
                }
            });
            await page.route('**/api/app/**', async (route) => {
                const answer = await api.answer(route.request());
                if (!answer) return;
                const { status, headers, body } = answer;
                await route.fulfill({ status, headers, body: JSON.stringify(body) });
            });
            await use(api);
            base.expect(api.unexpected, 'requests without a prepared answer').toEqual([]);
            const others = errors.filter(
                (text) => !api.expectedErrors?.test(text) && !(browserName === 'webkit' && isLateSize(text)),
            );
            base.expect(others, 'errors in the browser').toEqual([]);
        },
        { auto: true },
    ],
});

export { expect } from '@playwright/test';
