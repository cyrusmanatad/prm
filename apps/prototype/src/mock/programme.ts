import type { Volume } from '../app/view';
import type { LeadDetail, Outcome } from '../screens/leads/types';
import {
    candidatesOf,
    capReached,
    currentSubmission,
    grantedOf,
    holds,
    isOpen,
    isoDay,
} from '../screens/programme/model';
import type { Claim, Offer, OfferTerms, Programme, ProgrammeDesk, Setup, SharedLead } from '../screens/programme/types';
import { stamp } from './leads';
import { OWN_BRAND, startProgramme } from './programme-data';
import { storeOf, type Trouble } from './store';
import { clock, workspaces } from './workspaces';

/** The one place that plays Laravel for what a Brand and a creator share. Both sides read and write the same records. */
export interface ProgrammeStore extends ProgrammeDesk {
    get: () => Programme;
    subscribe: (listener: () => void) => () => void;
    arm: (trouble: Trouble | null, onUsed?: () => void) => void;
    /** Follows the private leads of a creator, as the trigger `app_sync_lead_registrations` does. */
    follow: (workspace: string, leads: LeadDetail[]) => void;
}

const UNAVAILABLE = 'This Brand is not available. The relationship may have ended or been paused.';
const refuse = (message: string) => ({ ok: false, problem: 'refused', message }) as const;
const stale = { ok: false, problem: 'conflict' } as const;
const done: Outcome = { ok: true, value: undefined };
export const DELETED = 'Deleted lead';
const GONE = refuse('It is no longer there. Go back to the list for the latest state.');

export function createProgramme(start: Programme, { delay = 400 }: { delay?: number } = {}): ProgrammeStore {
    let state = start;
    let trouble: { kind: Trouble; onUsed?: () => void } | null = null;
    let ids = 0;
    const listeners = new Set<() => void>();
    const set = (next: Partial<Programme>) => {
        state = { ...state, ...next };
        listeners.forEach((listener) => listener());
    };
    const now = () => stamp(new Date(clock.getTime() + (ids += 1) * 1000));
    const newId = (kind: string) => `${kind}-${(ids += 1)}`;
    const slug = (text: string, taken: { id: string }[], kind: string) => {
        const id =
            text
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || kind;
        return taken.some((row) => row.id === id) || id === 'new' ? newId(id) : id;
    };

    async function write<Value>(work: () => Outcome<Value>, rival: () => void = () => undefined) {
        await new Promise((ready) => setTimeout(ready, delay));
        const planned = trouble;
        trouble = null;
        if (planned) {
            planned.onUsed?.();
            if (planned.kind === 'fails') return { ok: false, problem: 'failed' } as const;
            rival();
        }
        return work();
    }

    type Versioned = 'campaigns' | 'offers' | 'claims' | 'shared';
    type Row<Key extends Versioned> = Programme[Key][number];
    /** Every change adds one to the version of its record. */
    function change<Key extends Versioned>(key: Key, id: string, next: Partial<Row<Key>>) {
        const rows = state[key] as Row<Key>[];
        set({ [key]: rows.map((row) => (row.id === id ? { ...row, ...next, version: row.version + 1 } : row)) });
    }
    const find = <Key extends Versioned>(key: Key, id: string) =>
        (state[key] as Row<Key>[]).find((row) => row.id === id);
    /** Runs `work` only with the latest version. */
    function on<Key extends Versioned>(
        key: Key,
        id: string,
        version: number,
        work: (row: Row<Key>) => Outcome | void,
        rival: (row: Row<Key>) => void,
    ) {
        return write(
            () => {
                const row = find(key, id);
                if (!row) return GONE;
                return row.version === version ? (work(row) ?? done) : stale;
            },
            () => {
                const row = find(key, id);
                if (row) rival(row);
            },
        );
    }

    const partnership = (id: string) => state.partnerships.find((row) => row.id === id);
    const usable = (id: string) => {
        const row = partnership(id);
        return row && !row.paused ? row : null;
    };
    const changeSetup = (id: string, next: (setup: Setup) => Partial<Setup>) =>
        set({ setups: state.setups.map((row) => (row.partnership_id === id ? { ...row, ...next(row) } : row)) });

    /** A claim that waits is cancelled when a lead behind it goes away. One that was decided stays. */
    function cancelClaims(leads: string[], cancel_reason: NonNullable<Claim['cancel_reason']>) {
        set({
            claims: state.claims.map((claim) =>
                claim.state === 'pending' && claim.leads.some(({ registration_id }) => leads.includes(registration_id))
                    ? { ...claim, state: 'cancelled', cancel_reason, version: claim.version + 1 }
                    : claim,
            ),
        });
    }
    /** What the owner deletes leaves no name, text or contact at the Brand, also where it was taken back before. */
    function forget(leads: string[]) {
        leads.forEach((id) =>
            change('shared', id, {
                display_name: DELETED,
                summary: '',
                share_contact: false,
                contact_name: null,
                contact_email: null,
                state: 'withdrawn',
                withdrawn_reason: 'source_deleted',
            }),
        );
        cancelClaims(leads, 'source_deleted');
        set({
            claims: state.claims.map((claim) => ({
                ...claim,
                leads: claim.leads.map((lead) =>
                    leads.includes(lead.registration_id) ? { ...lead, lead_name: DELETED } : lead,
                ),
            })),
        });
    }
    function takeBack(ids: string[], withdrawn_reason: 'partner' | 'partnership_ended') {
        ids.forEach((id) => change('shared', id, { state: 'withdrawn', withdrawn_reason }));
        cancelClaims(ids, withdrawn_reason === 'partner' ? 'withdrawn' : withdrawn_reason);
    }

    const linked = (campaign_id: string | null, before?: SharedLead['campaign']): SharedLead['campaign'] => {
        const campaign = campaign_id && state.campaigns.find(({ id }) => id === campaign_id);
        if (!campaign) return null;
        return before?.id === campaign.id ? before : { id: campaign.id, title: campaign.title, linked_at: now() };
    };

    function approve(claim: Claim, { amount_minor, reason }: Parameters<ProgrammeDesk['approve']>[2]) {
        const offer = find('offers', claim.offer_id)!;
        if (claim.state !== 'pending') return stale;
        if (capReached(state.claims, offer, claim.partnership_id))
            return refuse('Approving this award would exceed a cap on this incentive.');
        if (amount_minor !== offer.amount_minor && !reason.trim())
            return refuse('Say why the amount is different from the offer.');
        change('claims', claim.id, {
            state: 'approved',
            amount_minor,
            decision_reason: reason.trim() || null,
            decided_at: now(),
        });
        return done;
    }

    const cleaned = (terms: OfferTerms): OfferTerms => ({
        ...terms,
        title: terms.title.trim(),
        // The audience of an offer for a campaign is the partner of that campaign, and nobody else.
        audience: terms.campaign_id
            ? state.campaigns.flatMap(({ id, partnership_id }) =>
                  id === terms.campaign_id && partnership_id ? [partnership_id] : [],
              )
            : terms.audience,
    });
    const otherTerms = (offer: Offer) => change('offers', offer.id, { cap_total: (offer.cap_total ?? 0) + 5 });

    return {
        get: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        arm(kind, onUsed) {
            trouble = kind && { kind, onUsed };
        },

        // ----- The Brand ------------------------------------------------------------------------
        invite: (email, sends) =>
            write(() => {
                const recipient_email = email.trim().toLowerCase();
                const open = state.invitations.some(
                    (row) => row.status === 'pending' && row.recipient_email === recipient_email,
                );
                if (open) return refuse('Invitation unavailable. Check your role and outstanding invitations.');
                const id = newId('invitation');
                const at = now();
                set({
                    invitations: [
                        {
                            id,
                            recipient_email,
                            created_at: at,
                            expires_at: stamp(new Date(new Date(at).getTime() + 7 * 86_400_000)),
                            status: 'pending',
                            email_state: sends ? 'queued' : null,
                        },
                        ...state.invitations,
                    ],
                });
                return { ok: true, value: { url: `https://join.weavdash.example/i/${id}` } };
            }),
        revokeInvitation: (id) =>
            write(() => {
                const row = state.invitations.find((item) => item.id === id);
                if (row?.status !== 'pending') return GONE;
                set({
                    invitations: state.invitations.map((item) =>
                        item.id === id ? { ...item, status: 'revoked' } : item,
                    ),
                });
                return done;
            }),
        renewJoinLink: () =>
            write(() => {
                const number = (ids += 1);
                const joinLink = {
                    url: `https://join.weavdash.example/b/brindlecote-${number}`,
                    code: `TABLE-${number}X9P`,
                };
                set({ joinLink });
                return { ok: true, value: joinLink };
            }),
        disableJoinLink: () =>
            write(() => {
                set({ joinLink: null });
                return done;
            }),

        createCampaign: (title) =>
            write(() => {
                const id = slug(title, state.campaigns, 'campaign');
                set({
                    campaigns: [
                        {
                            id,
                            brand_id: OWN_BRAND,
                            title: title.trim(),
                            brief: '',
                            due_date: null,
                            status: 'draft',
                            partnership_id: null,
                            created_at: now(),
                            shared_at: null,
                            version: 1,
                        },
                        ...state.campaigns,
                    ],
                });
                return { ok: true, value: id };
            }),
        saveBrief: (id, version, brief, due_date) =>
            on(
                'campaigns',
                id,
                version,
                (row) => (row.status === 'draft' ? change('campaigns', id, { brief, due_date }) : stale),
                (row) => change('campaigns', id, { brief: `${row.brief}\n\nPlease show the maker’s mark.`.trim() }),
            ),
        shareCampaign: (id, version, partnership_id) =>
            on(
                'campaigns',
                id,
                version,
                (row) => {
                    if (row.status !== 'draft') return stale;
                    const partner = usable(partnership_id);
                    if (!partner || partner.professional) return refuse('This partner is not available.');
                    if (!row.brief.trim() || !row.due_date)
                        return refuse('Write the brief and set a due date before you share it.');
                    change('campaigns', id, { status: 'shared', partnership_id, shared_at: now() });
                    return done;
                },
                (row) => change('campaigns', id, { brief: `${row.brief}\n\nPlease show the maker’s mark.`.trim() }),
            ),

        createOffer: (terms) =>
            write(() => {
                const id = slug(terms.title, state.offers, 'offer');
                set({
                    offers: [
                        {
                            ...cleaned(terms),
                            id,
                            brand_id: OWN_BRAND,
                            state: 'draft',
                            shared_at: null,
                            ended_at: null,
                            version: 1,
                        },
                        ...state.offers,
                    ],
                });
                return { ok: true, value: id };
            }),
        saveOffer: (id, version, terms) =>
            on(
                'offers',
                id,
                version,
                (row) => (row.state === 'draft' ? change('offers', id, cleaned(terms)) : stale),
                otherTerms,
            ),
        shareOffer: (id, version) =>
            on(
                'offers',
                id,
                version,
                (row) => {
                    if (row.state !== 'draft') return stale;
                    const gaps =
                        !row.terms ||
                        !row.starts_on ||
                        !row.ends_on ||
                        row.ends_on < isoDay(clock) ||
                        !(row.reward_type === 'cash' ? row.amount_minor : row.reward_text) ||
                        !row.audience.length;
                    if (gaps) return refuse('Complete the offer before you share it. It must end today or later.');
                    change('offers', id, { state: 'shared', shared_at: now() });
                    return done;
                },
                otherTerms,
            ),
        endOffer: (id, version) =>
            on(
                'offers',
                id,
                version,
                (row) => (row.state === 'shared' ? change('offers', id, { state: 'ended', ended_at: now() }) : stale),
                (row) => change('offers', row.id, { state: 'ended', ended_at: now() }),
            ),

        approve: (id, version, decision) =>
            on(
                'claims',
                id,
                version,
                (claim) => approve(claim, decision),
                (claim) => approve(claim, { amount_minor: claim.amount_minor, reason: '' }),
            ),
        refuse: (id, version, reason) =>
            on(
                'claims',
                id,
                version,
                (claim) => {
                    if (claim.state !== 'pending') return stale;
                    change('claims', id, { state: 'rejected', decision_reason: reason, decided_at: now() });
                    return done;
                },
                (claim) => approve(claim, { amount_minor: claim.amount_minor, reason: '' }),
            ),
        reopen: (id, version, reason) =>
            on(
                'claims',
                id,
                version,
                (claim) => {
                    if (claim.state !== 'approved') return stale;
                    const offer = find('offers', claim.offer_id)!;
                    change('claims', id, {
                        state: 'pending',
                        amount_minor: offer.amount_minor,
                        decision_reason: reason,
                        decided_at: null,
                    });
                    return done;
                },
                () => change('claims', id, { state: 'fulfilled', fulfilled_on: isoDay(clock), reference: null }),
            ),
        deliver: (id, version, fulfilled_on, reference) =>
            on(
                'claims',
                id,
                version,
                (claim) => {
                    if (claim.state !== 'approved') return stale;
                    if (fulfilled_on > isoDay(clock)) return refuse('The delivery date cannot be in the future.');
                    change('claims', id, { state: 'fulfilled', fulfilled_on, reference: reference.trim() || null });
                    return done;
                },
                () =>
                    change('claims', id, {
                        state: 'pending',
                        decision_reason: 'We check one lead again.',
                        decided_at: null,
                    }),
            ),

        decideContract(partnership_id, submission, version, decision) {
            const decide = (accepted: boolean, reason: string | null) =>
                changeSetup(partnership_id, ({ submissions }) => ({
                    submissions: submissions.map((row) =>
                        row.id === submission
                            ? {
                                  ...row,
                                  state: accepted ? 'accepted' : 'changes_requested',
                                  reason,
                                  decided_at: now(),
                                  version: row.version + 1,
                              }
                            : row,
                    ),
                }));
            return write(
                () => {
                    const setup = state.setups.find((row) => row.partnership_id === partnership_id);
                    const row = setup?.submissions.find(({ id }) => id === submission);
                    if (!row) return GONE;
                    if (row.version !== version || row.state !== 'submitted') return stale;
                    if (decision.accept && row.scan !== 'clean')
                        return refuse('This file has not passed the security scan yet.');
                    decide(decision.accept, decision.accept ? null : decision.reason);
                    return done;
                },
                () => decide(true, null),
            );
        },
        confirmPayout: (id) =>
            write(
                () => {
                    if (!state.setups.find((row) => row.partnership_id === id)?.payout_change)
                        return refuse('There is no payout change to confirm now. Someone else may have confirmed it.');
                    changeSetup(id, () => ({ payout_change: null }));
                    return done;
                },
                () => changeSetup(id, () => ({ payout_change: null })),
            ),

        uploadTemplate: (partnership_id, file) =>
            write(() => {
                if (partnership_id && partnership(partnership_id)?.brand_id !== OWN_BRAND)
                    return refuse('This partner is not available. The partnership may have ended.');
                const own = state.templates.filter(
                    (row) => row.brand_id === OWN_BRAND && row.partnership_id === partnership_id,
                );
                const template = {
                    ...file,
                    id: newId('template'),
                    brand_id: OWN_BRAND,
                    partnership_id,
                    version: Math.max(0, ...own.map(({ version }) => version)) + 1,
                    created_at: now(),
                };
                // The default reaches every partner without an agreement of its own.
                const takes = (id: string) =>
                    partnership_id
                        ? id === partnership_id
                        : partnership(id)?.brand_id === OWN_BRAND &&
                          !state.templates.some((row) => row.partnership_id === id);
                set({
                    templates: [template, ...state.templates],
                    setups: state.setups.map((row) => (takes(row.partnership_id) ? { ...row, template } : row)),
                });
                return done;
            }),

        // ----- The creator ----------------------------------------------------------------------
        shareLead: (partnership_id, lead, input) =>
            write(() => {
                const at = usable(partnership_id);
                if (!at) return refuse(UNAVAILABLE);
                const before = state.shared.find(
                    (row) => row.partnership_id === partnership_id && row.source_id === lead.id,
                );
                if (before?.state === 'active') return { ok: true, value: before.id };
                const time = now();
                const values = {
                    display_name: input.display_name.trim(),
                    summary: input.summary.trim(),
                    stage: lead.stage,
                    share_contact: input.share_contact,
                    contact_name: input.share_contact ? lead.contact_name : null,
                    contact_email: input.share_contact ? lead.contact_email : null,
                    campaign: linked(input.campaign_id),
                    shared_updated_at: time,
                    state: 'active' as const,
                    withdrawn_reason: null,
                };
                // A lead that is shared again keeps the day of its first registration.
                if (before) {
                    change('shared', before.id, { ...values, event: 'updated' });
                    return { ok: true, value: before.id };
                }
                const id = newId('shared');
                set({
                    shared: [
                        {
                            ...values,
                            id,
                            registered_at: time,
                            event: 'registered',
                            partnership_id,
                            partner_name: at.creator_name,
                            partner_since: at.accepted_at,
                            brand_id: at.brand_id,
                            source_id: lead.id,
                            version: 1,
                        },
                        ...state.shared,
                    ],
                });
                return { ok: true, value: id };
            }),
        updateShared: (id, version, input, contact) =>
            on(
                'shared',
                id,
                version,
                (row) => {
                    if (row.state !== 'active') return stale;
                    if (!usable(row.partnership_id)) return refuse(UNAVAILABLE);
                    const supports = state.claims.some(
                        (claim) =>
                            holds(claim) &&
                            claim.leads.some(({ registration_id }) => registration_id === id) &&
                            find('offers', claim.offer_id)?.campaign_id,
                    );
                    if (supports && input.campaign_id !== (row.campaign?.id ?? null))
                        return refuse(
                            'This lead supports an incentive award for its source campaign, so the campaign cannot change.',
                        );
                    change('shared', id, {
                        display_name: input.display_name.trim(),
                        summary: input.summary.trim(),
                        share_contact: input.share_contact,
                        contact_name: input.share_contact ? contact.contact_name : null,
                        contact_email: input.share_contact ? contact.contact_email : null,
                        campaign: linked(input.campaign_id, row.campaign),
                        shared_updated_at: now(),
                        event: 'updated',
                    });
                    return done;
                },
                (row) => change('shared', id, { summary: `${row.summary} They decide in January.`.trim() }),
            ),
        withdraw: (id, version) =>
            on(
                'shared',
                id,
                version,
                (row) => (row.state === 'active' ? takeBack([id], 'partner') : GONE),
                (row) => change('shared', id, { summary: `${row.summary} They decide in January.`.trim() }),
            ),
        claim(offer_id, partnership_id, leads, note) {
            const add = (text: string) => {
                const offer = find('offers', offer_id)!;
                const id = newId('claim');
                set({
                    claims: [
                        {
                            id,
                            offer_id,
                            partnership_id,
                            state: 'pending',
                            leads: leads.map((registration_id) => ({
                                registration_id,
                                lead_name: find('shared', registration_id)!.display_name,
                                stage_at_claim: find('shared', registration_id)!.stage,
                            })),
                            note: text,
                            claimed_at: now(),
                            amount_minor: offer.amount_minor,
                            currency: offer.currency,
                            reward_text: offer.reward_text,
                            decision_reason: null,
                            decided_at: null,
                            fulfilled_on: null,
                            reference: null,
                            cancel_reason: null,
                            version: 1,
                        },
                        ...state.claims,
                    ],
                });
                return id;
            };
            return write<string>(
                () => {
                    const offer = find('offers', offer_id);
                    if (!usable(partnership_id) || !offer?.audience.includes(partnership_id))
                        return refuse(UNAVAILABLE);
                    if (!isOpen(offer, clock))
                        return refuse('This incentive is not accepting claims. It has ended or is outside its dates.');
                    const taken = state.claims.filter((row) => row.offer_id === offer_id && holds(row));
                    if (taken.some((row) => row.leads.some(({ registration_id }) => leads.includes(registration_id))))
                        return refuse(
                            'One of these leads already supports an award for this incentive. Choose another lead.',
                        );
                    if (
                        (offer.cap_per_partner !== null &&
                            taken.filter((row) => row.partnership_id === partnership_id).length >=
                                offer.cap_per_partner) ||
                        (offer.cap_total !== null && grantedOf(state.claims, offer_id).total >= offer.cap_total)
                    )
                        return refuse('No more awards are available for you on this incentive.');
                    const eligible = candidatesOf(offer, partnership_id, state).filter((row) => row.eligible);
                    const fits =
                        new Set(leads).size === offer.leads_per_award &&
                        leads.every((id) => eligible.some(({ lead }) => lead.id === id));
                    if (!fits) return refuse('Choose leads that meet the rule. Refresh the page if a lead changed.');
                    return { ok: true, value: add(note.trim()) };
                },
                // Someone else in the same workspace sends the same claim first.
                () => void add(''),
            );
        },
        shareDetails: (id) =>
            write(() => {
                const at = usable(id);
                const creator = state.creators.find(({ workspace }) => workspace === at?.workspace);
                if (!at || !creator) return refuse(UNAVAILABLE);
                const shares = state.setups.find((row) => row.partnership_id === id)?.details_shared_at;
                changeSetup(id, () =>
                    shares
                        ? { details: null, details_shared_at: null }
                        : { details: creator.details, details_shared_at: now() },
                );
                return done;
            }),
        choosePayout: (id, method) =>
            write(() => {
                const at = usable(id);
                const creator = state.creators.find(({ workspace }) => workspace === at?.workspace);
                if (!at || !creator) return refuse(UNAVAILABLE);
                const payout = creator.methods.find((row) => row.id === method) ?? null;
                changeSetup(id, (setup) => ({
                    payout,
                    payout_at: now(),
                    // The Brand confirms a change with the partner before it pays. The first method is no change.
                    payout_change:
                        payout && setup.payout && setup.payout.id !== payout.id
                            ? { changed_at: now(), previous_masked: setup.payout.masked }
                            : payout
                              ? setup.payout_change
                              : null,
                }));
                return done;
            }),
        uploadContract: (id, file) =>
            write(() => {
                const setup = state.setups.find((row) => row.partnership_id === id);
                if (!usable(id) || !setup?.template) return refuse(UNAVAILABLE);
                const current = currentSubmission(setup);
                if (current && current.state !== 'changes_requested')
                    return refuse('A signed copy is already there. The Brand decides on it first.');
                changeSetup(id, ({ submissions }) => ({
                    submissions: [
                        {
                            id: newId('submission'),
                            template_id: setup.template!.id,
                            ...file,
                            scan: 'clean',
                            state: 'submitted',
                            reason: null,
                            created_at: now(),
                            decided_at: null,
                            version: 1,
                        },
                        ...submissions.map((row) => ({ ...row, state: 'superseded' as const })),
                    ],
                }));
                return done;
            }),

        // ----- Either side ----------------------------------------------------------------------
        endPartnership: (id) =>
            write(() => {
                const row = partnership(id);
                if (!row) return GONE;
                const { brand_id, workspace, creator_name } = row;
                takeBack(
                    state.shared
                        .filter((row) => row.partnership_id === id && row.state === 'active')
                        .map((row) => row.id),
                    'partnership_ended',
                );
                set({
                    partnerships: state.partnerships.filter((row) => row.id !== id),
                    former: [...state.former, { id, brand_id, workspace, creator_name }],
                    campaigns: state.campaigns.map((row) =>
                        row.partnership_id === id && row.status === 'shared' ? { ...row, status: 'ended' } : row,
                    ),
                    claims: state.claims.map((row) =>
                        row.partnership_id === id && row.state === 'pending'
                            ? {
                                  ...row,
                                  state: 'cancelled',
                                  cancel_reason: 'partnership_ended',
                                  version: row.version + 1,
                              }
                            : row,
                    ),
                });
                // The details and the signed contracts stay with the Brand. Where to pay does not.
                changeSetup(id, () => ({ payout: null, payout_at: null, payout_change: null }));
                return done;
            }),

        follow(workspace, leads) {
            const own = state.partnerships.filter((row) => row.workspace === workspace);
            const all = [...own, ...state.former.filter((row) => row.workspace === workspace)].map(({ id }) => id);
            const gone: string[] = [];
            for (const row of state.shared) {
                if (!all.includes(row.partnership_id) || row.withdrawn_reason === 'source_deleted') continue;
                const lead = leads.find(({ id }) => id === row.source_id);
                if (!lead) gone.push(row.id);
                else if (row.state !== 'active') continue;
                else if (
                    lead.stage !== row.stage ||
                    (row.share_contact &&
                        (lead.contact_name !== row.contact_name || lead.contact_email !== row.contact_email))
                ) {
                    change('shared', row.id, {
                        stage: lead.stage,
                        ...(row.share_contact && {
                            contact_name: lead.contact_name,
                            contact_email: lead.contact_email,
                        }),
                        shared_updated_at: lead.updated_at,
                        event: 'updated',
                    });
                }
            }
            if (gone.length) forget(gone);
            // "Add a lead" can share it at once, with its name only.
            for (const lead of leads) {
                for (const { brand_name, registered_at } of lead.sharing) {
                    const brand = state.brands.find(({ name }) => name === brand_name);
                    const at = own.find(({ brand_id }) => brand_id === brand?.id);
                    if (!at || state.shared.some((row) => row.partnership_id === at.id && row.source_id === lead.id))
                        continue;
                    set({
                        shared: [
                            {
                                id: newId('shared'),
                                display_name: lead.brand_name,
                                stage: lead.stage,
                                registered_at,
                                shared_updated_at: registered_at,
                                event: 'registered',
                                partnership_id: at.id,
                                partner_name: at.creator_name,
                                partner_since: at.accepted_at,
                                summary: '',
                                share_contact: false,
                                contact_name: null,
                                contact_email: null,
                                campaign: null,
                                brand_id: at.brand_id,
                                source_id: lead.id,
                                state: 'active',
                                withdrawn_reason: null,
                                version: 1,
                            },
                            ...state.shared,
                        ],
                    });
                }
            }
        },
    };
}

const stores = new Map<Volume, ProgrammeStore>();

/** What is shared in one volume, the same for every workspace and both sides. It follows the leads of the creators. */
export function programmeOf(volume: Volume): ProgrammeStore {
    const found = stores.get(volume);
    if (found) return found;
    const store = createProgramme(startProgramme(volume));
    stores.set(volume, store);
    for (const { id, experience } of workspaces) {
        if (experience === 'brand') continue;
        const leads = storeOf(id, experience, volume);
        const follow = () => store.follow(id, leads.get().leads);
        leads.subscribe(follow);
        follow();
    }
    return store;
}
