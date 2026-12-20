import type { StageValue } from '@weavdash/ui/stage';
import type { Experience, Volume } from '../app/view';
import type { Desk, LeadDetail, LeadInput, Outcome, Records, Reminder } from '../screens/leads/types';
import { stamp, startRecords } from './leads';
import { clock } from './workspaces';

/** What happens to the next write. It is used up by that write. */
export type Trouble = 'fails' | 'conflict';

/** The one place that plays Laravel: it checks versions and rules, and keeps everything in memory until a reload. */
export interface Store extends Desk {
    get: () => Records;
    subscribe: (listener: () => void) => () => void;
    /** Prepares trouble for the next write. `onUsed` is called when it has happened. */
    arm: (trouble: Trouble | null, onUsed?: () => void) => void;
    kernel: Kernel;
}

/** For the stores of other areas, such as onboarding: they share the clock, the waiting and the prepared trouble. */
export interface Kernel {
    write: <Value>(work: () => Outcome<Value>, rival: () => void) => Promise<Outcome<Value>>;
    now: () => string;
    newId: (kind: string) => string;
    /** Changes what another area says about a lead. It is no edit of the lead, so its version stays. */
    changeLead: (id: string, change: (lead: LeadDetail) => LeadDetail) => void;
    /** Adds a lead that someone outside sent in, with the sentence of its first entry. Returns its id. */
    addLead: (input: LeadInput, body: string) => string;
    isFull: () => boolean;
}

const REFUSED_DELETE =
    'This lead has onboarding history. Retain the lead and revoke invitation access from Onboarding requests.';
const FULL =
    'Workspace access is inactive or its record quota has been reached. Existing records remain available. Contact your administrator.';

const NEXT_STAGE: Partial<Record<StageValue, StageValue>> = {
    lead: 'pitched',
    pitched: 'negotiating',
    negotiating: 'onboarded',
    onboarded: 'active',
    active: 'repeat-client',
};

export function createStore(
    records: Records,
    { delay = 400, isFull = () => false }: { delay?: number; isFull?: () => boolean } = {},
): Store {
    let state = records;
    let trouble: { kind: Trouble; onUsed?: () => void } | null = null;
    let ids = 0;
    const listeners = new Set<() => void>();
    const set = (next: Partial<Records>) => {
        state = { ...state, ...next };
        listeners.forEach((listener) => listener());
    };
    /** The clock of the prototype stands still, so every write is a second later than the one before. */
    const now = () => stamp(new Date(clock.getTime() + (ids += 1) * 1000));
    const newId = (kind: string) => `${kind}-${(ids += 1)}`;

    const changeLead = (id: string, change: (lead: LeadDetail) => LeadDetail) =>
        set({ leads: state.leads.map((lead) => (lead.id === id ? change(lead) : lead)) });
    const changeReminder = (id: string, change: Partial<Reminder>) =>
        set({
            reminders: state.reminders.map((item) =>
                item.id === id ? { ...item, ...change, version: item.version + 1 } : item,
            ),
        });

    /** Every write of a lead adds one entry to its history and one to its version, as App\Services\Pipeline does. */
    const record = (lead: LeadDetail, kind: string, body: string, change: Partial<LeadDetail>): LeadDetail => {
        const at = now();
        return {
            ...lead,
            ...change,
            version: lead.version + 1,
            updated_at: at,
            activities: [{ id: newId('activity'), kind, body, occurred_at: at }, ...lead.activities],
        };
    };
    const moved = (lead: LeadDetail, stage: StageValue) =>
        record(lead, 'stage', `Stage changed from ${lead.stage} to ${stage}.`, { stage });

    /** Waits like a request, then lets the prepared trouble happen, or does the work. */
    async function write<Value>(work: () => Outcome<Value>, rival: () => void): Promise<Outcome<Value>> {
        await new Promise((done) => setTimeout(done, delay));
        const planned = trouble;
        trouble = null;
        if (planned) {
            planned.onUsed?.();
            if (planned.kind === 'fails') return { ok: false, problem: 'failed' };
            rival();
        }
        return work();
    }

    const done: Outcome = { ok: true, value: undefined };
    const stale = { ok: false, problem: 'conflict' } as const;
    /** Both snooze routes validate `after:now`. A full update takes any date. */
    const past = (due: Date, field: string): Outcome | null =>
        due > clock ? null : { ok: false, problem: 'refused', message: `The ${field} field must be a date after now.` };

    /** Someone else moves the lead one stage on, but never to the stage that this write asks for. */
    const movedByOther = (avoid?: StageValue) => (lead: LeadDetail) => {
        const next = NEXT_STAGE[lead.stage] ?? 'active';
        return moved(lead, next === avoid ? (NEXT_STAGE[next] ?? 'lead') : next);
    };
    function onLead(
        id: string,
        version: number,
        work: (lead: LeadDetail) => Outcome,
        rival: (lead: LeadDetail) => LeadDetail = movedByOther(),
    ) {
        return write(
            () => {
                const lead = state.leads.find((row) => row.id === id);
                return lead?.version === version ? work(lead) : stale;
            },
            () => changeLead(id, rival),
        );
    }

    function onReminder(id: string, version: number, work: () => Outcome | void) {
        const rival = () => {
            const row = state.reminders.find((item) => item.id === id);
            if (row) changeReminder(id, { title: `${row.title} (with the new dates)` });
        };
        return write(() => {
            if (state.reminders.find((item) => item.id === id)?.version !== version) return stale;
            return work() ?? done;
        }, rival);
    }

    const addLead = (input: LeadInput, body: string) => {
        const at = now();
        const id = newId('enquiry');
        const activities = [{ id: newId('activity'), kind: 'created', body, occurred_at: at }];
        const rest = { stage: 'lead', version: 1, onboarding: null } as const;
        set({
            leads: [{ ...input, ...rest, sharing: [], linked: [], id, updated_at: at, activities }, ...state.leads],
        });
        return id;
    };

    return {
        kernel: { write, now, newId, changeLead, addLead, isFull },
        get: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        arm(kind, onUsed) {
            trouble = kind && { kind, onUsed };
        },

        create: (input, shareWith) =>
            write(
                () => {
                    if (isFull()) return { ok: false, problem: 'refused', message: FULL };
                    const at = now();
                    const id = newId(
                        input.brand_name
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/^-|-$/g, '') || 'lead',
                    );
                    const brand = state.brands.find((row) => row.id === shareWith);
                    const lead: LeadDetail = {
                        ...input,
                        id,
                        stage: 'lead',
                        version: 1,
                        updated_at: at,
                        activities: [
                            { id: newId('activity'), kind: 'created', body: 'Lead captured.', occurred_at: at },
                        ],
                        onboarding: null,
                        sharing: brand
                            ? [{ brand_name: brand.brand_name, paused: false, registered_at: at, campaign: null }]
                            : [],
                        linked: [],
                    };
                    set({ leads: [lead, ...state.leads] });
                    return { ok: true, value: id };
                },
                () => undefined,
            ),
        update: (id, version, input) =>
            onLead(
                id,
                version,
                () => {
                    changeLead(id, (lead) => record(lead, 'updated', 'Lead details updated.', input));
                    return done;
                },
                (lead) =>
                    record(lead, 'updated', 'Lead details updated.', {
                        value_minor: String(Number(lead.value_minor) + 20_000),
                    }),
            ),
        move: (id, version, stage) =>
            onLead(
                id,
                version,
                () => {
                    changeLead(id, (lead) => moved(lead, stage));
                    return done;
                },
                movedByOther(stage),
            ),
        snooze: (id, version, due) =>
            onLead(id, version, () => {
                const refused = past(due, 'next action due');
                if (refused) return refused;
                const next_action_due = stamp(due);
                changeLead(id, (lead) =>
                    record(lead, 'snoozed', `Next action moved to ${next_action_due}.`, { next_action_due }),
                );
                return done;
            }),
        log: (id, version, kind, body) =>
            onLead(id, version, () => {
                // A reply clears the next action and cancels the follow-ups (logged-reply-cancellation.sql).
                changeLead(id, (lead) => record(lead, kind, body, kind === 'reply' ? { next_action_due: null } : {}));
                return done;
            }),
        remove: (id, version) =>
            onLead(id, version, (lead) => {
                if (lead.onboarding) return { ok: false, problem: 'refused', message: REFUSED_DELETE };
                set({
                    leads: state.leads.filter((row) => row.id !== id),
                    reminders: state.reminders.filter((item) => item.pipeline_entry_id !== id),
                });
                return done;
            }),

        addReminder: (entry, title, due) =>
            write(
                () => {
                    const id = newId('reminder');
                    set({
                        reminders: [
                            ...state.reminders,
                            { id, title, pipeline_entry_id: entry, due_at: stamp(due), completed_at: null, version: 1 },
                        ],
                    });
                    return { ok: true, value: id };
                },
                () => undefined,
            ),
        updateReminder: (id, version, title, due) =>
            onReminder(id, version, () => changeReminder(id, { title, due_at: stamp(due) })),
        finishReminder: (id, version) => onReminder(id, version, () => changeReminder(id, { completed_at: now() })),
        reopenReminder: (id, version) => onReminder(id, version, () => changeReminder(id, { completed_at: null })),
        snoozeReminder: (id, version, due) =>
            onReminder(id, version, () => {
                const refused = past(due, 'due at');
                if (!refused) changeReminder(id, { due_at: stamp(due), completed_at: null });
                return refused ?? undefined;
            }),
        removeReminder: (id, version) =>
            onReminder(id, version, () => set({ reminders: state.reminders.filter((item) => item.id !== id) })),
    };
}

const stores = new Map<string, Store>();
/** Only one workspace is open at a time, so its plan can stand outside the stores. */
const plan = { full: false };
export const setPlanFull = (full: boolean) => {
    plan.full = full;
};

/** The records of one workspace and volume, the same for every screen. */
export function storeOf(workspace: string, experience: Exclude<Experience, 'brand'>, volume: Volume): Store {
    const key = `${workspace}/${volume}`;
    const found = stores.get(key) ?? createStore(startRecords(experience, volume), { isFull: () => plan.full });
    stores.set(key, found);
    return found;
}
