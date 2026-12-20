import { useSyncExternalStore } from 'react';
import { professionalHub } from '../mock/creator';
import { storeOf } from '../mock/store';
import { usePlace } from './use-place';

const NOTHING = { leads: [], reminders: [], brands: [] };

/** The records of the open workspace and what can be done with them. A Brand has none of its own. */
export function useDesk() {
    const { experience, workspace, view } = usePlace();
    const store = experience === 'brand' ? null : storeOf(workspace.id, experience, view.data);
    const records = useSyncExternalStore(store?.subscribe ?? (() => () => undefined), store?.get ?? (() => NOTHING));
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
        hub,
        /** How many leads the plan has room for. Only a Professional has a limit. */
        plan: clients ? { used: clients.used, limit: clients.limit, full: clients.used >= clients.limit } : null,
    };
}
