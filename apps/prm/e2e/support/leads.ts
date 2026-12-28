import type { Page, Request } from '@playwright/test';
import { leadStage, type Lead, type LeadList, type LeadStage } from '../../src/features/leads/api/schemas';
import { changed, leadId } from '../../test/support/lead-lists';
import { recorded, type Recorded } from '../../test/support/recorded';
import type { FakeApi } from './api';
import { bodyOf, leadWith } from './lead';

const asked = (request: Request) => Object.fromEntries(new URL(request.url()).searchParams);
const PAGE = 25;

/**
 * The leads of a workspace, answered as Laravel does it: filtered by stage and name, ordered by the last activity or
 * by name, in pages of 25, with counts and totals. A move with an old version is refused.
 */
export class LeadServer {
    canWrite = true;
    /** Each change is the latest activity. */
    #minute = 0;

    constructor(
        readonly api: FakeApi,
        public leads: Lead[],
    ) {
        api.on('GET /pipeline', (request) => this.list(request));
        api.on('GET /pipeline/*', (request) => this.record(request));
        api.on('POST /pipeline/*/stage', (request) => this.move(request));
        api.on('PATCH /pipeline/*', (request) => {
            const { version: _version, notes: _notes, ...details } = bodyOf(request);
            this.change(idOf(request), details);
            return recorded('patch-pipeline-entry/success');
        });
    }

    /** Someone changes a lead: the person in front of the screen, or another one. */
    change(id: string, changes: Partial<Lead>): void {
        this.#minute += 1;
        const at = `2026-01-10T11:${String(this.#minute).padStart(2, '0')}:00+00:00`;
        this.leads = this.leads.map((lead) =>
            lead.id === id ? { ...lead, last_activity_at: at, version: lead.version + 1, ...changes } : lead,
        );
    }

    /** A new fact that is no activity. A row that shows it proves that the list was read again. */
    rename(id: string, contact_name: string): void {
        this.leads = this.leads.map((lead) => (lead.id === id ? { ...lead, contact_name } : lead));
    }

    list(request: Request): Recorded {
        const { q = '', stage = '', due, sort = 'activity', direction, cursor } = asked(request);
        const value = (lead: Lead) => (sort === 'brand' ? lead.brand_name : lead.last_activity_at);
        const sign = (direction ?? (sort === 'brand' ? 'asc' : 'desc')) === 'asc' ? 1 : -1;
        const named = this.leads.filter(
            ({ brand_name, next_action_due: next }) =>
                brand_name.toLowerCase().includes(q.toLowerCase()) &&
                (!due || (next !== null && next < '2026-01-10T12:00:00')),
        );
        const found = named
            .filter((lead) => stage === '' || lead.stage === stage)
            .sort((a, b) => sign * value(a).localeCompare(value(b), 'en', { numeric: true }));
        const start = cursor ? found.findIndex(({ id }) => id === cursor) + 1 : 0;
        const entries = found.slice(start, start + PAGE);
        const open = found.filter((lead) => lead.stage !== 'lost');
        return changed('get-pipeline/first-page', () => ({
            canWrite: this.canWrite,
            entries,
            nextCursor: start + PAGE < found.length ? entries.at(-1)!.id : null,
            counts: countsOf(found),
            stageCounts: countsOf(named),
            totals: [...new Set(open.map(({ currency }) => currency))].sort().map((currency) => {
                const leads = open.filter((lead) => lead.currency === currency);
                const sum = leads.reduce((sum, lead) => sum + BigInt(lead.value_minor), 0n);
                return { currency, amount_minor: String(sum), count: leads.length };
            }),
            filters: { q, stage: stage as LeadList['filters']['stage'], due: Boolean(due) },
        }));
    }

    record(request: Request): Recorded {
        const lead = this.leads.find(({ id }) => id === idOf(request));
        return lead ? leadWith(lead, this.canWrite) : recorded('get-pipeline-entry/not-found');
    }

    move(request: Request): Recorded {
        const { stage, version } = bodyOf(request) as { stage: LeadStage; version: number };
        const lead = this.leads.find(({ id }) => id === idOf(request));
        if (!this.canWrite) return recorded('post-pipeline-entry-stage/read-only');
        if (!lead) return recorded('post-pipeline-entry-stage/not-found');
        if (lead.version !== version) return recorded('post-pipeline-entry-stage/version-conflict');
        this.change(lead.id, { stage });
        return recorded('post-pipeline-entry-stage/success');
    }
}

const idOf = (request: Request) => /pipeline\/([^/]+)/.exec(new URL(request.url()).pathname)![1]!;
const countsOf = (leads: Lead[]) =>
    leadStage.options
        .map((stage) => ({ stage, count: leads.filter((lead) => lead.stage === stage).length }))
        .filter(({ count }) => count > 0);

/** What was sent about leads, in order: `POST 1/stage`, `GET 1`, `GET ?stage=active`, `GET list`. */
export const trafficOf = (api: FakeApi, from = 0) =>
    api.requests.slice(from).flatMap((request) => {
        const { pathname, search } = new URL(request.url());
        const [, place] = /\/pipeline\/?(.*)$/.exec(pathname) ?? [];
        if (place === undefined) return [];
        const named = place.replace(/^[^/]+/, (id) => String(Number(id.split('-').at(-1))));
        return [`${request.method()} ${named || search || 'list'}`];
    });

export const rowOf = (page: Page, number: number) => page.locator(`[data-row="${leadId(number)}"]`);
export const moveButton = (page: Page, number: number) =>
    page.getByRole('button', { name: `Move Lead ${number}`, exact: true });

/** Opens the menu of a row and chooses a stage. */
export async function moveTo(page: Page, number: number, stage: string) {
    // While a menu fades out, it takes a press on another button as one outside.
    await page.getByRole('menu').waitFor({ state: 'detached' });
    await moveButton(page, number).click();
    await page.getByRole('menuitemradio', { name: stage, exact: true }).click();
}

/**
 * A slow device: what the cache tells the screen waits until `draw`, while requests and answers go on. The query library
 * tells everything in timers without a delay.
 */
export async function holdDrawing(page: Page) {
    await page.evaluate(() => {
        const real = window.setTimeout.bind(window);
        const waiting: (() => void)[] = [];
        window.setTimeout = ((run: () => void, delay = 0, ...rest: unknown[]) => {
            if (delay) return real(run, delay, ...rest);
            return waiting.push(run);
        }) as typeof window.setTimeout;
        Object.assign(window, {
            draw: () => {
                window.setTimeout = real;
                waiting.forEach((run) => real(run));
            },
        });
    });
    return {
        /** Draws once the last answer to these requests has been taken in. */
        draw: async () => {
            // Nothing on the screen tells it. The answer is in the page by then, and only its few promises are left.
            await page.waitForTimeout(300);
            await page.evaluate(() => (window as unknown as { draw: () => void }).draw());
        },
    };
}
