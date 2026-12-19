import type { StageValue } from '@weavdash/ui/stage';

/*
 * What current endpoints return. `CreatorHome` and `BrandHome` follow App\Services\PortalHome; the comments name the
 * other sources. A field without a source is a gap and is marked.
 */

/** An amount in minor units of one currency. Amounts in different currencies are never added together. */
export interface Money {
    currency: string;
    amount_minor: string;
}

export interface StageCount {
    value: StageValue;
    count: number;
    totals: Money[];
}

export interface CreatorHome {
    tasks: {
        reminders: { id: string; title: string; due_at: string; lead: string | null; entry_id: string | null }[];
        reminderTotal: number;
        onboarding: { id: string; label: string; lead: string; submitted_at: string | null }[];
        onboardingTotal: number;
        leadsDue: number;
        dueLeads: { id: string; name: string; next_action_due: string }[];
        approvals: number;
    };
    metrics: { openLeads: number; openValue: Money[]; partnerships: number | null };
    stages: StageCount[];
    recent: {
        id: string;
        name: string;
        stage: StageValue;
        currency: string;
        value_minor: string;
        next_action_due: string | null;
        updated_at: string;
    }[];
    activity: { id: string; kind: string; entry_id: string; name: string; body: string; occurred_at: string }[];
    profilePublished: boolean;
}

/** App\Services\ProfessionalHub and PilotEntitlements: the parts of the Hub that Home does not have yet. */
export interface ProfessionalHub {
    subscription: {
        state: 'active' | 'expired';
        plan: { name: string; ends_at: string };
        usage: { resource: string; used: number; limit: number }[];
    };
    /** Null for everyone but the owner. */
    invoices: { drafts: number; dueWeek: number } | null;
    payments: number | null;
}

export interface BrandHome {
    tasks: { pendingInvitations: number | null };
    metrics: { activePartners: number; leadsRegistered: number; registeredRecent: number };
    stages: StageCount[];
    activity: {
        id: string;
        display_name: string;
        stage: StageValue;
        partner_name: string;
        registered_at: string;
        shared_updated_at: string;
        event: 'registered' | 'updated';
    }[];
    /** GET /brand/incentives: claims to decide and approved rewards that are not recorded as delivered. */
    awards: {
        id: string;
        state: 'pending' | 'approved';
        incentive_title: string;
        partner_name: string;
        currency: string | null;
        amount_minor: string | null;
        reward_text: string | null;
        lead_count: number;
        claimed_at: string;
        decided_at: string | null;
    }[];
    /** GET /brand/enablement: partners with something to check. */
    setup: {
        partnership_id: string;
        partner_name: string;
        contract: 'submitted' | 'accepted' | 'awaiting';
        payout_changed: boolean;
        updated_at: string;
    }[];
    /** GET /brand, sorted by last activity. A paused partnership has no figures. */
    partners: {
        id: string;
        creator_name: string;
        accepted_at: string;
        paused: boolean;
        leads_total: number | null;
        leads_recent: number | null;
        shared_at: string | null;
    }[];
}
