import type { StageValue } from '@weavdash/ui/stage';
import type { Outcome, Registration } from '../leads/types';
import type { Money } from '../shared/format';

/*
 * What a Brand and a creator share: App\Services\Portals, LeadRegistrations, Campaigns, Incentives and Enablement. Both
 * sides read the same records here, as both read the same database.
 *
 * Gaps to close before production:
 * - No endpoint has the history of one partnership. The overview puts it together from the roster, the registered leads,
 *   campaigns, rewards and setup, and only one page of each arrives. A lead brings its last change, not those before.
 * - The partner page of a Brand has ten leads a page, and no campaigns, rewards or setup. Campaigns, rewards and setup
 *   have no filter for one partner.
 * - Nothing says who made a claim, who decided on it, or who ended an offer.
 * - Home gets no reward, setup or campaign of a creator, so it cannot say that a claim was decided.
 * - An offer ends without a date of its own in the answer for the partner.
 * - A cancelled claim has no date: Laravel fills `decided_at` only for a decision.
 * - The partner is not told that its Brand still has to confirm a changed payout method. Only the Brand gets that flag.
 * - No answer tells a Brand that a creator is a Professional, who can only share leads.
 */

export interface Brand {
    id: string;
    name: string;
}

/** GET /brand: one row of the roster. GET /partner: the same relationship, seen from the creator. */
export interface Partnership {
    id: string;
    brand_id: string;
    /** The workspace of the prototype behind it. The other partners have none that can be opened. */
    workspace: string | null;
    creator_name: string;
    /** A Professional shares leads only. Campaigns, rewards and setup are for Partners. */
    professional: boolean;
    accepted_at: string;
    /** One of the two workspaces is suspended. Nothing is shared meanwhile. */
    paused: boolean;
    signed_in_at: string | null;
    /** What the creator shows to every connected Brand. */
    profile: SharedProfile | null;
}

export interface SharedProfile {
    contact_name: string;
    contact_email: string;
    website_url: string;
    description: string;
}

/** A partnership that ended. The Brand keeps the details as last shared and the signed contracts. */
export interface FormerPartner {
    id: string;
    brand_id: string;
    workspace: string | null;
    creator_name: string;
}

export interface Invitation {
    id: string;
    recipient_email: string;
    created_at: string;
    expires_at: string;
    status: 'pending' | 'accepted' | 'revoked' | 'expired';
    /** Null if the Brand passes the link on itself. */
    email_state: 'queued' | 'sent' | 'failed' | null;
}

/** One link for everyone. It connects whoever opens it, at once. */
export interface JoinLink {
    url: string;
    code: string;
}

/** A lead that a creator registered with a Brand. The Brand reads it as `Registration`. */
export interface SharedLead extends Registration {
    brand_id: string;
    /** The private lead behind it. Null for creators without a workspace here. Never sent to the Brand. */
    source_id: string | null;
    state: 'active' | 'withdrawn';
    withdrawn_reason: 'partner' | 'source_deleted' | 'partnership_ended' | null;
    version: number;
}

export interface Campaign {
    id: string;
    brand_id: string;
    title: string;
    brief: string;
    /** A date without a time. */
    due_date: string | null;
    status: 'draft' | 'shared' | 'ended';
    partnership_id: string | null;
    created_at: string;
    shared_at: string | null;
    version: number;
}

export type RewardType = 'cash' | 'non_cash' | 'percent';

export interface OfferTerms {
    title: string;
    terms: string;
    reward_type: RewardType;
    amount_minor: string | null;
    currency: string | null;
    reward_text: string | null;
    /** A lead counts from this stage on. */
    rule_stage: StageValue;
    leads_per_award: number;
    campaign_id: string | null;
    starts_on: string | null;
    ends_on: string | null;
    /** Null means no limit. */
    cap_per_partner: number | null;
    /** Null means no limit. A partner never gets the number, only whether something is left (`has_room`). */
    cap_total: number | null;
    /** The partnerships that may claim. */
    audience: string[];
}

export interface Offer extends OfferTerms {
    id: string;
    brand_id: string;
    state: 'draft' | 'shared' | 'ended';
    shared_at: string | null;
    ended_at: string | null;
    version: number;
}

export type ClaimState = 'pending' | 'approved' | 'fulfilled' | 'rejected' | 'cancelled';

export interface CitedLead {
    registration_id: string;
    /** Stays when the lead is no longer shared, and becomes "Deleted lead" when its owner deletes it. */
    lead_name: string;
    stage_at_claim: StageValue;
}

export interface Claim {
    id: string;
    offer_id: string;
    partnership_id: string;
    state: ClaimState;
    /** The leads that support it, with the name and stage each one had when the claim was made. */
    leads: CitedLead[];
    note: string;
    claimed_at: string;
    /** What was offered at first, and later what was approved. */
    amount_minor: string | null;
    currency: string | null;
    reward_text: string | null;
    /** Why it was refused, put back to pending, or approved with another amount. The partner reads it. */
    decision_reason: string | null;
    decided_at: string | null;
    fulfilled_on: string | null;
    reference: string | null;
    cancel_reason: 'withdrawn' | 'source_deleted' | 'partnership_ended' | null;
    version: number;
}

export type ContractState = 'awaiting' | 'submitted' | 'changes_requested' | 'accepted';

/** One version of an agreement: the default of a Brand, or the one for a partner on other terms. */
export interface ContractTemplate {
    id: string;
    brand_id: string;
    /** Null for the default. */
    partnership_id: string | null;
    name: string;
    version: number;
    size: number;
    created_at: string;
}

export interface Submission {
    id: string;
    /** The version that was signed. A later one does not change it. */
    template_id: string;
    name: string;
    size: number;
    scan: 'pending' | 'clean' | 'rejected';
    state: 'submitted' | 'changes_requested' | 'accepted' | 'superseded';
    reason: string | null;
    created_at: string;
    decided_at: string | null;
    version: number;
}

/** Laravel sends the number masked. Only `POST /enablement/payout/reveal` has it in full, with a password and a log. */
export interface PayoutMethod {
    id: string;
    kind: 'bank' | 'gcash' | 'maya' | 'paypal';
    bank_name: string | null;
    holder_name: string;
    masked: string;
}

/** GET /brand/enablement/{partnership} and GET /partner/enablement. */
export interface Setup {
    partnership_id: string;
    /** The one to sign: the newest for this partner, otherwise the newest default. */
    template: ContractTemplate | null;
    details_shared_at: string | null;
    details: { business_name: string; contact_name: string; phone: string; email: string; address: string } | null;
    /** Newest first. */
    submissions: Submission[];
    payout: PayoutMethod | null;
    payout_at: string | null;
    /** Waits until the Brand has confirmed it with the partner. */
    payout_change: { changed_at: string; previous_masked: string | null } | null;
}

/** What belongs to the creator's workspace and is shared with one Brand or another. */
export interface CreatorSetup {
    workspace: string;
    methods: PayoutMethod[];
    details: NonNullable<Setup['details']>;
}

export interface Programme {
    brands: Brand[];
    partnerships: Partnership[];
    former: FormerPartner[];
    invitations: Invitation[];
    joinLink: JoinLink | null;
    shared: SharedLead[];
    campaigns: Campaign[];
    offers: Offer[];
    claims: Claim[];
    /** GET /brand/enablement?tab=templates. Newest first. */
    templates: ContractTemplate[];
    setups: Setup[];
    creators: CreatorSetup[];
}

export interface ShareInput {
    display_name: string;
    summary: string;
    share_contact: boolean;
    campaign_id: string | null;
}

/** The writes of both sides. Laravel checks the role, which the screens do here. */
export interface ProgrammeDesk {
    /* The Brand */
    invite: (email: string, sends: boolean) => Promise<Outcome<{ url: string }>>;
    revokeInvitation: (id: string) => Promise<Outcome>;
    renewJoinLink: () => Promise<Outcome<JoinLink>>;
    disableJoinLink: () => Promise<Outcome>;
    createCampaign: (title: string) => Promise<Outcome<string>>;
    saveBrief: (id: string, version: number, brief: string, dueDate: string | null) => Promise<Outcome>;
    shareCampaign: (id: string, version: number, partnership: string) => Promise<Outcome>;
    createOffer: (terms: OfferTerms) => Promise<Outcome<string>>;
    saveOffer: (id: string, version: number, terms: OfferTerms) => Promise<Outcome>;
    shareOffer: (id: string, version: number) => Promise<Outcome>;
    endOffer: (id: string, version: number) => Promise<Outcome>;
    approve: (
        id: string,
        version: number,
        decision: { amount_minor: string | null; reason: string },
    ) => Promise<Outcome>;
    refuse: (id: string, version: number, reason: string) => Promise<Outcome>;
    reopen: (id: string, version: number, reason: string) => Promise<Outcome>;
    deliver: (id: string, version: number, on: string, reference: string) => Promise<Outcome>;
    decideContract: (
        partnership: string,
        submission: string,
        version: number,
        decision: { accept: true } | { accept: false; reason: string },
    ) => Promise<Outcome>;
    confirmPayout: (partnership: string) => Promise<Outcome>;
    /** A new version of the default, or of the one for a partner. */
    uploadTemplate: (partnership: string | null, file: { name: string; size: number }) => Promise<Outcome>;
    /* The creator */
    shareLead: (
        partnership: string,
        lead: { id: string; stage: StageValue; contact_name: string | null; contact_email: string | null },
        input: ShareInput,
    ) => Promise<Outcome<string>>;
    updateShared: (
        id: string,
        version: number,
        input: ShareInput,
        contact: { contact_name: string | null; contact_email: string | null },
    ) => Promise<Outcome>;
    withdraw: (id: string, version: number) => Promise<Outcome>;
    claim: (offer: string, partnership: string, leads: string[], note: string) => Promise<Outcome<string>>;
    shareDetails: (partnership: string) => Promise<Outcome>;
    choosePayout: (partnership: string, method: string | null) => Promise<Outcome>;
    uploadContract: (partnership: string, file: { name: string; size: number }) => Promise<Outcome>;
    /* Either side */
    endPartnership: (id: string) => Promise<Outcome>;
}

export type Reward = Pick<OfferTerms, 'reward_type' | 'reward_text'> & Partial<Money>;
