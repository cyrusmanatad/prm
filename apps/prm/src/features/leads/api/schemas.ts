import { z } from 'zod';
import { count, currency, id, instant, message, minorAmount, version } from '../../../lib/contracts/shared.ts';

/** App\Enums\PipelineStage. */
export const leadStage = z.enum(['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client', 'lost']);
export type LeadStage = z.infer<typeof leadStage>;

export const lead = z.object({
    id,
    brand_name: z.string().min(1),
    contact_name: z.string().nullable(),
    contact_email: z.string().nullable(),
    stage: leadStage,
    value_minor: minorAmount,
    currency,
    version,
    next_action_due: instant.nullable(),
    /** Latest entry of the activity log, which also records edits and stage changes. */
    last_activity_at: instant,
});
export type Lead = z.infer<typeof lead>;

export const leadDetail = lead.extend({
    notes: z.string(),
    updated_at: instant,
    /** The latest 50, newest first. */
    activities: z.array(
        z.object({
            id,
            kind: z.enum(['created', 'updated', 'stage', 'snoozed', 'note', 'email', 'chat', 'call', 'reply']),
            body: z.string(),
            occurred_at: instant,
        }),
    ),
    onboarding: z
        .object({
            id,
            status: z.enum(['draft', 'submitted', 'correction', 'accepted', 'revoked']),
            created_at: instant,
        })
        .nullable(),
    sharing: z.array(
        z.object({
            brand_name: z.string(),
            paused: z.boolean(),
            registered_at: instant,
            campaign: z.object({ id, title: z.string() }).nullable(),
        }),
    ),
});
export type LeadDetail = z.infer<typeof leadDetail>;

const workspace = z.object({ id, name: z.string().min(1) });
const stageCount = z.object({ stage: leadStage, count });

export const leadList = z.object({
    workspace,
    canWrite: z.boolean(),
    entries: z.array(lead),
    /** Send it back unchanged, with the same filters and order. A lead can come twice if it was changed in between. */
    nextCursor: z.string().min(1).nullable(),
    /** `counts` follows all filters; `stageCounts` follows all but the stage. Stages without a lead are left out. */
    counts: z.array(stageCount),
    stageCounts: z.array(stageCount),
    totals: z.array(z.object({ currency, amount_minor: minorAmount, count })),
    stages: z.array(z.object({ value: leadStage, label: z.string().min(1) })),
    filters: z.object({ q: z.string(), stage: leadStage.or(z.literal('')), due: z.boolean() }),
    /** The lead named by `?entry=`. */
    selected: leadDetail.nullable(),
    registration: z.object({
        canRegister: z.boolean(),
        brands: z.array(z.object({ id, brand_name: z.string(), paused: z.boolean(), shared: count })),
    }),
    rewards: z.object({
        earned: z.array(z.object({ currency, minor: minorAmount })),
        nonCash: count,
        awaiting: count,
    }),
});
export type LeadList = z.infer<typeof leadList>;

export const leadRecord = z.object({ workspace, canWrite: z.boolean(), entry: leadDetail });
export type LeadRecord = z.infer<typeof leadRecord>;

export const createdLead = z.object({ id, registered: z.boolean(), message: message.min(1) });
export type CreatedLead = z.infer<typeof createdLead>;
