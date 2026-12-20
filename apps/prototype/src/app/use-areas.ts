import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState, useSyncExternalStore } from 'react';
import { mediaKitOf } from '../mock/media-kit';
import { moneyOf } from '../mock/money';
import { onboardingOf } from '../mock/onboarding';
import type { Outcome } from '../screens/leads/types';
import type { Presence } from '../screens/media-kit/types';
import { listSearch } from '../screens/leads/model';
import { money } from '../screens/shared/format';
import { areaSearch, type AreaSearch } from './area-search';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';
import { parseSearch } from './view';

interface Readable<State> {
    get: () => State;
    subscribe: (listener: () => void) => () => void;
}
const NEVER = () => () => undefined;

/** Follows a store, or stands still without one. */
export function useHeld<State>(store: Readable<State> | null, nothing: State): State {
    return useSyncExternalStore(store?.subscribe ?? NEVER, store?.get ?? (() => nothing));
}

const NO_REQUESTS = { requests: [] };
const NO_BOOKS = { invoices: [], payments: [] };
const NO_PRESENCE: Presence = { kit: null, images: [], links: [], views: 0, received: 0, today: 0 };

/** The stores of onboarding, money and the media kit for the open workspace. A Brand has none. */
export function useAreas() {
    const { workspace, experience, view } = usePlace();
    const { store } = useDesk();
    const onboarding = store && onboardingOf(store, workspace.name);
    const books = store && moneyOf(store);
    const kit = store && mediaKitOf(store, experience === 'professional', view.data);
    return {
        onboarding,
        requests: useHeld(onboarding, NO_REQUESTS).requests,
        money: books,
        books: useHeld(books, NO_BOOKS),
        kit,
        presence: useHeld(kit, NO_PRESENCE),
    };
}

/** What the page of a record is called, for the title and the bar at the top. */
export function useRecordName(): string | undefined {
    const { area, record } = usePlace();
    const { requests, books } = useAreas();
    if (!record || record === 'new') return undefined;
    if (area.id === 'onboarding') return requests.find(({ id }) => id === record)?.brand_name ?? 'Onboarding request';
    if (area.id === 'money') {
        const payment = books.payments.find(({ id }) => id === record);
        if (payment) return `${money(payment)} received`;
        return books.invoices.find(({ id }) => id === record)?.recipient_name ?? 'Money';
    }
    return undefined;
}

/** How many rows of a list are loaded, by its address, so that a return finds the same row in the same place. */
const loaded = new Map<string, number>();

type Filters = AreaSearch & { q?: string };

/** The search and the filters of a list, as the address has them. */
export function useAreaList(step: number) {
    const { search, view, area, href } = usePlace();
    const raw: Record<string, unknown> = useSearch({ strict: false });
    const navigate = useNavigate();
    const filters: Filters = { ...areaSearch(raw), q: listSearch(raw).q ?? '' };
    const params = (next: Filters) => {
        const all = { ...filters, ...next };
        return { ...areaSearch({ ...all }), ...listSearch({ q: all.q }) };
    };
    const hrefWith = (next: Filters) => {
        const plain = href(area.id);
        const query = new URLSearchParams(Object.entries(params(next)) as [string, string][]).toString();
        return query ? `${plain}${plain.includes('?') ? '&' : '?'}${query}` : plain;
    };
    const address = hrefWith({});
    const [list, setList] = useState(() => ({ address, shown: loaded.get(address) ?? step }));
    // Other filters are another list, which starts with its first rows.
    if (list.address !== address) setList({ address, shown: step });
    return {
        filters,
        hrefWith,
        onChange: (next: Filters) =>
            void navigate({
                to: '.',
                search: { ...parseSearch({ ...search }), ...params(next) },
                replace: true,
                resetScroll: false,
            }),
        shown: list.shown,
        onShow: (shown: number) => {
            loaded.set(address, shown);
            setList({ address, shown });
        },
        status: view.state === 'loading' || view.state === 'error' ? view.state : ('ready' as const),
    };
}

/** For a dialog that asked: why nothing was changed. After a conflict the latest version must be seen first. */
export function notDone(what: string, outcome: Extract<Outcome, { ok: false }>) {
    if (outcome.problem === 'refused') return { message: outcome.message };
    return outcome.problem === 'conflict'
        ? { message: `${what} Someone else changed it first. Check the latest version.`, final: true }
        : { message: `${what} WeavDash did not answer.` };
}
