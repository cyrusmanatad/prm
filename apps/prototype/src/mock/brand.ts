import { stages } from '@weavdash/ui/stage';
import type { Role, Volume } from '../app/view';
import type { BrandHome } from '../screens/home/types';
import { contractOf, listRoster, needsReview, rosterOf } from '../screens/programme/model';
import type { Programme } from '../screens/programme/types';
import { OWN_BRAND, startProgramme } from './programme-data';
import { clock } from './workspaces';

/** App\Services\PortalHome, worked out from the same records as every other screen. */
export function brandHome(volume: Volume, role: Role, programme: Programme = startProgramme(volume)): BrandHome {
    const manages = role === 'owner' || role === 'admin';
    const leads = programme.shared.filter(({ brand_id, state }) => brand_id === OWN_BRAND && state === 'active');
    const month = new Date(clock.getTime() - 30 * 86_400_000);
    const partners = rosterOf(programme, OWN_BRAND, clock);
    const name = (id: string) => partners.find((row) => row.id === id)?.creator_name ?? 'A former partner';
    const offers = programme.offers.filter(({ brand_id }) => brand_id === OWN_BRAND);
    return {
        tasks: {
            pendingInvitations: manages
                ? programme.invitations.filter(({ status }) => status === 'pending').length
                : null,
        },
        metrics: {
            activePartners: partners.length,
            leadsRegistered: leads.length,
            registeredRecent: leads.filter(({ registered_at }) => new Date(registered_at) >= month).length,
        },
        stages: stages.map(({ value }) => ({
            value,
            count: leads.filter(({ stage }) => stage === value).length,
            totals: [],
        })),
        activity: [...leads].sort((a, b) => b.shared_updated_at.localeCompare(a.shared_updated_at)).slice(0, 10),
        awards: programme.claims.flatMap(({ offer_id, partnership_id, leads: cited, state, ...claim }) => {
            const offer = offers.find(({ id }) => id === offer_id);
            return offer && (state === 'pending' || state === 'approved')
                ? [
                      {
                          ...claim,
                          state,
                          partner_name: name(partnership_id),
                          incentive_title: offer.title,
                          lead_count: cited.length,
                      },
                  ]
                : [];
        }),
        setup: programme.setups
            .filter((setup) => partners.some(({ id }) => id === setup.partnership_id) && needsReview(setup))
            .map((setup) => {
                const contract = contractOf(setup);
                return {
                    partnership_id: setup.partnership_id,
                    partner_name: name(setup.partnership_id),
                    contract: contract === 'changes_requested' ? 'awaiting' : contract,
                    payout_changed: setup.payout_change !== null,
                    updated_at:
                        (contract === 'submitted' ? setup.submissions[0]?.created_at : undefined) ??
                        setup.payout_change?.changed_at ??
                        '',
                };
            }),
        partners: listRoster(partners, { q: '', order: 'last_active' }).slice(0, 5),
    };
}
