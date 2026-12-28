import { QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { useUpdateLead, type LeadInput } from '../src/features/leads/api/writes';
import { ServicesProvider } from '../src/lib/session/context';
import { leadId } from './support/lead-lists';
import { recorded } from './support/recorded';
import { A, Backend, context, createBrowser, json, workspace, type Tab } from './support/backend';

const LEAD = leadId(1);
const input: LeadInput & { version: number } = {
    brand_name: 'Aster Coffee',
    contact_name: null,
    contact_email: null,
    notes: '',
    value_minor: '0',
    currency: 'PHP',
    next_action_due: null,
    version: 1,
};

let tab: Tab;
afterEach(() => tab.close());

test('a save whose role changes just before the lead is loaded again leaves nothing in the cache', async () => {
    const backend = new Backend();
    tab = createBrowser(backend).openTab();
    await tab.session.start(A);
    backend.on(`PATCH /pipeline/${LEAD}`, (request) =>
        backend.inWorkspace(request, recorded('patch-pipeline-entry/success').body),
    );
    backend.on(`GET /pipeline/${LEAD}`, (request) => backend.inWorkspace(request, {}));

    let run: ReturnType<typeof useUpdateLead>['run'] | undefined;
    function Screen() {
        run = useUpdateLead(LEAD).run;
        return null;
    }
    renderToString(
        <QueryClientProvider client={tab.queryClient}>
            <ServicesProvider services={tab}>
                <Screen />
            </ServicesProvider>
        </QueryClientProvider>,
    );

    // The save is there. While the read that is under way is given up, the session finds another role.
    const cancel = vi.spyOn(tab.queryClient, 'cancelQueries').mockImplementationOnce(async () => {
        backend.on('GET /session/context', () =>
            json(context({ workspace: workspace(A, { role: 'viewer' }) }), 200, { 'X-Workspace-Id': A }),
        );
        await tab.session.reload();
    });
    await expect(run!(input)).resolves.toEqual({ kind: 'left' });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(tab.open().role).toBe('viewer');
    // The key is the same for both roles, so even a read that fails would stand on the new screen.
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
    expect(backend.sent(`GET /pipeline/${LEAD}`)).toEqual([]);
});
