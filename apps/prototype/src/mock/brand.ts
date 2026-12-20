import { stages } from '@weavdash/ui/stage';
import type { Role, Volume } from '../app/view';
import type { BrandHome } from '../screens/home/types';
import { registrationsOf } from './registrations';
import { clock } from './workspaces';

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
    const leads = registrationsOf(volume);
    const month = new Date(clock.getTime() - 30 * 86_400_000);
    const registered = {
        metrics: {
            leadsRegistered: leads.length,
            registeredRecent: leads.filter(({ registered_at }) => new Date(registered_at) >= month).length,
        },
        stages: stages.map(({ value }) => ({
            value,
            count: leads.filter(({ stage }) => stage === value).length,
            totals: [],
        })),
        activity: [...leads].sort((a, b) => b.shared_updated_at.localeCompare(a.shared_updated_at)).slice(0, 10),
    };
    if (volume === 'empty') {
        return {
            tasks: { pendingInvitations: manages ? 0 : null },
            ...registered,
            metrics: { activePartners: 0, ...registered.metrics },
            awards: [],
            setup: [],
            partners: [],
        };
    }
    const busy = volume === 'busy';
    return {
        tasks: { pendingInvitations: manages ? (busy ? 9 : 2) : null },
        ...registered,
        metrics: { activePartners: busy ? 64 : 6, ...registered.metrics },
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
