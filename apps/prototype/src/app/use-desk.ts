import { useMemo, useSyncExternalStore } from 'react';
import { professionalHub } from '../mock/creator';
import { programmeOf } from '../mock/programme';
import { OWN_BRAND } from '../mock/programme-data';
import { storeOf } from '../mock/store';
import type { Records } from '../screens/leads/types';
import type { Programme } from '../screens/programme/types';
import { usePlace } from './use-place';

const NOTHING = { leads: [], reminders: [], brands: [] };

/** The records of the open workspace and what can be done with them. A Brand has none of its own. */
export function useDesk() {
    const { experience, workspace, view } = usePlace();
    const store = experience === 'brand' ? null : storeOf(workspace.id, experience, view.data);
    const own = useSyncExternalStore(store?.subscribe ?? (() => () => undefined), store?.get ?? (() => NOTHING));
    /** What the Brand and its partners share, the same for both sides. */
    const programmeStore = programmeOf(view.data);
    const programme = useSyncExternalStore(programmeStore.subscribe, programmeStore.get);
    const records = useMemo(() => withSharing(own, programme, workspace.id), [own, programme, workspace.id]);
    const hub =
        experience === 'professional'
            ? professionalHub(view.data, view.role, view.state, {
                  clients: records.leads.length,
                  full: view.plan === 'full',
              })
            : null;
    const clients = hub?.subscription.usage[0];
    return {
        store,
        records,
        programmeStore,
        programme,
        /** The leads that partners registered with this Brand. */
        registrations: useMemo(
            () =>
                experience === 'brand'
                    ? programme.shared.filter(({ brand_id, state }) => brand_id === OWN_BRAND && state === 'active')
                    : [],
            [experience, programme.shared],
        ),
        hub,
        /** How many leads the plan has room for. Only a Professional has a limit. */
        plan: clients ? { used: clients.used, limit: clients.limit, full: clients.used >= clients.limit } : null,
    };
}

/** A lead says with whom it is shared, and a new one can be shared with every connected Brand. */
function withSharing(records: Records, { partnerships, shared, brands }: Programme, workspace: string): Records {
    const own = partnerships
        .filter((row) => row.workspace === workspace)
        .map((row) => ({
            id: row.brand_id,
            partnership: row.id,
            brand_name: brands.find(({ id }) => id === row.brand_id)?.name ?? '',
            paused: row.paused,
        }));
    return {
        ...records,
        brands: own,
        leads: records.leads.map((lead) => ({
            ...lead,
            sharing: own.flatMap(({ partnership, brand_name, paused }) => {
                const row = shared.find(
                    ({ partnership_id, source_id, state }) =>
                        partnership_id === partnership && source_id === lead.id && state === 'active',
                );
                return row ? [{ brand_name, paused, registered_at: row.registered_at, campaign: row.campaign }] : [];
            }),
        })),
    };
}
