import type { StageValue } from '@weavdash/ui/stage';
import type { Role, Volume } from '../app/view';
import type { BrandHome, StageCount } from '../screens/home/types';

const stages = (...counts: number[]): StageCount[] =>
    (['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client', 'lost'] as StageValue[]).map(
        (value, index) => ({ value, count: counts[index] ?? 0, totals: [] }),
    );

type Award = BrandHome['awards'][number];
const award = (
    id: string,
    partner_name: string,
    incentive_title: string,
    claimed_at: string,
    lead_count: number,
    amount?: number,
    rest?: Partial<Award>,
): Award => ({
    id,
    state: 'pending',
    partner_name,
    incentive_title,
    claimed_at,
    lead_count,
    currency: amount ? 'EUR' : null,
    amount_minor: amount ? String(amount * 100) : null,
    reward_text: amount ? null : 'A set of six plates',
    decided_at: null,
    ...rest,
});

type Partner = BrandHome['partners'][number];
const partner = (
    id: string,
    creator_name: string,
    accepted_at: string,
    leads_total: number,
    leads_30d: number,
    last_active: Partner['last_active'],
): Partner => ({ id, creator_name, accepted_at, leads_total, leads_30d, last_active, paused: false });

export function brandHome(volume: Volume, role: Role): BrandHome {
    const manages = role === 'owner' || role === 'admin';
    if (volume === 'empty') {
        return {
            tasks: { pendingInvitations: manages ? 0 : null },
            metrics: { activePartners: 0, leadsRegistered: 0, registeredRecent: 0 },
            stages: stages(),
            activity: [],
            awards: [],
            setup: [],
            partners: [],
        };
    }
    const busy = volume === 'busy';
    return {
        tasks: { pendingInvitations: manages ? (busy ? 9 : 2) : null },
        metrics: busy
            ? { activePartners: 64, leadsRegistered: 212, registeredRecent: 38 }
            : { activePartners: 6, leadsRegistered: 17, registeredRecent: 5 },
        stages: busy ? stages(71, 48, 33, 21, 19, 9, 11) : stages(5, 4, 3, 2, 1, 1, 1),
        activity: [
            {
                id: 'reg-1',
                display_name: 'Oatmere Kitchen',
                stage: 'negotiating',
                partner_name: 'Tomas Rell',
                registered_at: '2026-12-02T10:00:00',
                shared_updated_at: '2026-12-17T08:05:00',
                event: 'updated',
            },
            {
                id: 'reg-2',
                display_name: 'Gullwick Guesthouse',
                stage: 'lead',
                partner_name: 'Ines Okafor-Vale',
                registered_at: '2026-12-16T15:30:00',
                shared_updated_at: '2026-12-16T15:30:00',
                event: 'registered',
            },
            {
                id: 'reg-3',
                display_name: 'Tarnside Supper Club',
                stage: 'onboarded',
                partner_name: 'Tomas Rell',
                registered_at: '2026-11-20T09:00:00',
                shared_updated_at: '2026-12-15T12:44:00',
                event: 'updated',
            },
            {
                id: 'reg-4',
                display_name: 'Merrow Street Deli',
                stage: 'pitched',
                partner_name: 'Kofi Lanstrom',
                registered_at: '2026-12-11T13:10:00',
                shared_updated_at: '2026-12-11T13:10:00',
                event: 'registered',
            },
        ],
        awards: [
            award('w1', 'Tomas Rell', 'Winter introductions', '2026-12-11T16:20:00', 2, 150),
            award('w2', 'Ines Okafor-Vale', 'First restaurant order', '2026-12-16T09:45:00', 1),
            ...(busy
                ? [
                      award('w4', 'Bea Quillfeather', 'Winter introductions', '2026-12-12T08:15:00', 1, 75),
                      award('w5', 'Priya Dunmore', 'Winter introductions', '2026-12-13T19:02:00', 3, 225),
                      award('w6', 'Joss Amberley', 'First restaurant order', '2026-12-14T11:26:00', 1),
                      award('w7', 'Noor Vanterpool', 'Winter introductions', '2026-12-15T17:50:00', 1, 75),
                  ]
                : []),
            award('w3', 'Kofi Lanstrom', 'Winter introductions', '2026-12-04T10:00:00', 1, 75, {
                state: 'approved',
                decided_at: '2026-12-10T10:00:00',
            }),
        ],
        setup: [
            {
                partnership_id: 'juniper-hale',
                partner_name: 'Juniper Hale',
                contract: 'submitted',
                payout_changed: false,
                updated_at: '2026-12-15T13:05:00',
            },
            {
                partnership_id: 'priya-dunmore',
                partner_name: 'Priya Dunmore',
                contract: 'accepted',
                payout_changed: true,
                updated_at: '2026-12-16T20:31:00',
            },
        ],
        partners: [
            partner('tomas-rell', 'Tomas Rell', '2026-03-09T10:00:00', 7, 2, {
                at: '2026-12-17T08:05:00',
                kind: 'lead_updated',
            }),
            partner('priya-dunmore', 'Priya Dunmore', '2026-09-21T10:00:00', 3, 0, {
                at: '2026-12-16T20:30:00',
                kind: 'signed_in',
            }),
            partner('ines-okafor-vale', 'Ines Okafor-Vale', '2026-05-18T10:00:00', 4, 2, {
                at: '2026-12-16T15:30:00',
                kind: 'lead_registered',
            }),
            partner('kofi-lanstrom', 'Kofi Lanstrom', '2026-08-03T10:00:00', 3, 1, {
                at: '2026-12-11T13:10:00',
                kind: 'lead_registered',
            }),
            partner('juniper-hale', 'Juniper Hale', '2026-12-07T10:00:00', 0, 0, null),
        ],
    };
}
