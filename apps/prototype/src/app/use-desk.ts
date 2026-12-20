import { useSyncExternalStore } from 'react';
import { professionalHub } from '../mock/creator';
import { moneyOf } from '../mock/money';
import { onboardingOf } from '../mock/onboarding';
import { storeOf } from '../mock/store';
import { clock } from '../mock/workspaces';
import { dueThisWeek } from '../screens/money/model';
import { usePlace } from './use-place';

const NEVER = () => () => undefined;
const NO_REQUESTS = { requests: [] };
const NO_BOOKS = { invoices: [], payments: [] };
const NOTHING = { leads: [], reminders: [], brands: [] };

/** The records of the open workspace and what can be done with them. A Brand has none of its own. */
export function useDesk() {
    const { experience, workspace, view } = usePlace();
    const store = experience === 'brand' ? null : storeOf(workspace.id, experience, view.data);
    const records = useSyncExternalStore(store?.subscribe ?? (() => () => undefined), store?.get ?? (() => NOTHING));
    const onboarding = store && onboardingOf(store, workspace.name);
    const money = store && moneyOf(store);
    const { requests } = useSyncExternalStore(onboarding?.subscribe ?? NEVER, onboarding?.get ?? (() => NO_REQUESTS));
    const books = useSyncExternalStore(money?.subscribe ?? NEVER, money?.get ?? (() => NO_BOOKS));
    const hub =
        experience === 'professional'
            ? professionalHub(view.data, view.role, view.state, {
                  clients: records.leads.length,
                  full: view.plan === 'full',
                  requests: requests.length,
                  invoices: {
                      drafts: books.invoices.filter(({ status }) => status === 'draft').length,
                      dueWeek: dueThisWeek(books.invoices, clock),
                  },
                  payments: books.payments.filter(({ status }) => status === 'recorded').length,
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
