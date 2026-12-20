import type { StageValue } from '@weavdash/ui/stage';
import type { ConversationKind } from '../shared/events';
import type { Money } from '../shared/format';

/*
 * What current endpoints return: App\Services\Pipeline (GET /pipeline), App\Services\Crm (GET /crm) and
 * App\Services\LeadRegistrations (GET /brand/lead-registrations).
 *
 * Gaps to close before production:
 * - GET /pipeline has one order, newest first. It has no `sort`, and no date of the last contact in the list.
 * - GET /crm cannot filter reminders by lead, so a lead cannot ask for its own.
 * - The detail of a lead has the 50 latest entries and no way to the older ones, no author, and one onboarding request.
 * - POST /pipeline/{id}/activities takes no time and knows no meeting. An entry cannot be changed or deleted.
 * - A next action is a date without a text.
 * - No invoice or payment names its lead.
 * - The detail of a lead does not say what a Brand was given (name, summary, contact), nor whether it has follow-up
 *   drafts, which are deleted with it.
 * - GET /brand/lead-registrations filters by campaign, but its rows do not name one. Only the detail does.
 */

/** A row of the list. */
export interface Lead {
    id: string;
    brand_name: string;
    contact_name: string | null;
    contact_email: string | null;
    stage: StageValue;
    /** Minor units. An empty value is stored as 0. */
    value_minor: string;
    currency: string;
    next_action_due: string | null;
    version: number;
}

export interface Activity {
    id: string;
    kind: string;
    body: string;
    occurred_at: string;
}

export type OnboardingStatus = 'draft' | 'submitted' | 'correction' | 'accepted' | 'revoked';

/** One lead with everything that belongs to it. */
export interface LeadDetail extends Lead {
    notes: string;
    updated_at: string;
    /** Newest first, at most 50 from the server. */
    activities: Activity[];
    onboarding: {
        id: string;
        status: OnboardingStatus;
        created_at: string;
        submitted_at: string | null;
        /** Gap: no endpoint says when the answers were accepted. */
        accepted_at?: string;
    } | null;
    sharing: {
        brand_name: string;
        paused: boolean;
        registered_at: string;
        campaign: { id: string; title: string } | null;
    }[];
    /** GET /crm?entry=: the contacts linked to this lead, with nothing but their name. */
    linked: { id: string; name: string }[];
}

/** GET /crm. `pipeline_entry_id` is null for a reminder without a lead. */
export interface Reminder {
    id: string;
    pipeline_entry_id: string | null;
    title: string;
    due_at: string;
    completed_at: string | null;
    version: number;
}

/** What POST and PATCH /pipeline take. */
export type LeadInput = Pick<
    LeadDetail,
    'brand_name' | 'contact_name' | 'contact_email' | 'notes' | 'value_minor' | 'currency' | 'next_action_due'
>;

/**
 * What became of a write. `conflict` is the 409 of a version that is no longer the latest, `refused` a rule with its
 * message, and `failed` an error of the server, which saves nothing.
 */
export type Outcome<Value = void> =
    | { ok: true; value: Value }
    | { ok: false; problem: 'conflict' | 'failed' }
    | { ok: false; problem: 'refused'; message: string };

/** The writes of one workspace. */
export interface Desk {
    create: (input: LeadInput, shareWith: string | null) => Promise<Outcome<string>>;
    update: (id: string, version: number, input: LeadInput) => Promise<Outcome>;
    move: (id: string, version: number, stage: StageValue) => Promise<Outcome>;
    snooze: (id: string, version: number, due: Date) => Promise<Outcome>;
    log: (id: string, version: number, kind: ConversationKind, body: string) => Promise<Outcome>;
    remove: (id: string, version: number) => Promise<Outcome>;
    addReminder: (entry: string | null, title: string, due: Date) => Promise<Outcome<string>>;
    updateReminder: (id: string, version: number, title: string, due: Date) => Promise<Outcome>;
    finishReminder: (id: string, version: number) => Promise<Outcome>;
    reopenReminder: (id: string, version: number) => Promise<Outcome>;
    snoozeReminder: (id: string, version: number, due: Date) => Promise<Outcome>;
    removeReminder: (id: string, version: number) => Promise<Outcome>;
}

/** Everything the store holds for one workspace. Leads come newest first, as Laravel orders them. */
export interface Records {
    leads: LeadDetail[];
    reminders: Reminder[];
    /** Connected Brands that a new lead can be shared with. Owners and admins only. */
    brands: { id: string; brand_name: string; paused: boolean }[];
}

/** Laravel sends the latest 50 entries of a lead, and nothing older. */
export const HISTORY_LIMIT = 50;
/** Rows in one answer of the list. */
export const PAGE_SIZE = 25;

export interface Listing<Row> {
    rows: Row[];
    total: number;
    /** For every stage, under all filters but the stage itself. */
    stageCounts: Record<StageValue, number>;
    /** One for each currency, without lost leads. */
    totals: Money[];
}

/** A lead that a partner registered with this Brand (GET /brand/lead-registrations). */
export interface Registration {
    id: string;
    display_name: string;
    stage: StageValue;
    registered_at: string;
    shared_updated_at: string;
    event: 'registered' | 'updated';
    partnership_id: string;
    partner_name: string;
    partner_since: string;
    summary: string;
    share_contact: boolean;
    contact_name: string | null;
    contact_email: string | null;
    campaign: { id: string; title: string; linked_at: string } | null;
}
