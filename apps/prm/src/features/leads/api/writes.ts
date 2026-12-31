import { useMutation } from '@tanstack/react-query';
import { ApiError } from '../../../lib/errors/api-error';
import type { WriteRequest } from '../../../lib/http/client';
import { scopedCache } from '../../../lib/http/queries';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { done } from '../../../lib/contracts/shared.ts';
import { followed, withLead, type LeadPages } from './known-lead';
import { moved, moveKey, type Move } from './moves';
import { leadKeys, leadQuery } from './queries';
import { createdLead, type Lead, type LeadDetail, type LeadList } from './schemas.ts';

/** The details that POST and PATCH /pipeline take. Both want all of them. */
export interface LeadInput {
    brand_name: string;
    contact_name: string | null;
    contact_email: string | null;
    notes: string;
    /** Minor units, as text. */
    value_minor: string;
    currency: string;
    /** With `Z` or an offset. */
    next_action_due: string | null;
}

export type FailedWrite = {
    kind: 'failed';
    error: ApiError;
    /** The browser had no connection before and after, so nothing was sent. */
    offline: boolean;
    /** The lead as it is now, loaded after a conflict or an unclear result. Null if that failed too. */
    latest: LeadDetail | null;
};
export type WriteResult<Answer> =
    /** `latest` is the lead with its new version, or null if it could not be loaded again. */
    | { kind: 'saved'; answer: Answer; latest: LeadDetail | null }
    | FailedWrite
    /** The workspace is no longer open, or was opened anew for another role. The answer must not be shown. */
    | { kind: 'left' };

interface Write<Values, Answer> {
    request: (values: Values) => WriteRequest<Answer>;
    /** The lead that it changes. A new one is not known yet. */
    leadOf?: (values: Values) => string;
    /** The lead before a success, and after it in case it cannot be loaded again. */
    change?: (values: Values) => { before: Lead; after: Lead };
    mutationKey?: readonly unknown[];
}

/** After these the lead on the screen is not what Laravel has. */
const isOutdated = ({ code, isOutcomeUnknown }: ApiError) =>
    isOutcomeUnknown || code === 'version_conflict' || code === 'not_found';

/**
 * One write in the workspace of the screen. An answer brings no new version, so the lead is loaded again after a
 * success, and also when the lead on the screen turned out to be old. Then every list gets what is known of the lead,
 * and is read again: at once if it is shown, otherwise when it is shown next. A write is never repeated here.
 */
function useWrite<Values, Answer>({ request, leadOf, change, mutationKey }: Write<Values, Answer>) {
    const { api, session, queryClient } = useServices();
    const { scope } = useWorkspace();
    const cache = scopedCache(queryClient, session, scope);

    async function reload(leadId: string | undefined): Promise<LeadDetail | null> {
        if (leadId === undefined || !session.isCurrent(scope)) return null;
        // A read that is under way may have started before the write, so it does not count.
        await cache.cancel(leadKeys.record(leadId));
        const query = { ...leadQuery(api, scope, leadId), staleTime: 0, networkMode: 'always' as const };
        // The keys of another role are the same, so a late one must not start a read there.
        if (!session.isCurrent(scope)) return null;
        return queryClient.fetchQuery(query).then(
            ({ entry }) => entry,
            () => null,
        );
    }

    function updateLists(lead: Lead | null | undefined, before?: Lead): void {
        cache.change<LeadPages | LeadList>(leadKeys.lists, (list) => {
            if (!('pages' in list)) return list;
            return followed(lead ? withLead(list, lead, before) : list);
        });
        void cache.invalidate(leadKeys.lists);
    }

    async function write(values: Values): Promise<WriteResult<Answer>> {
        const wasOffline = !navigator.onLine;
        const leadId = leadOf?.(values);
        let result: WriteResult<Answer>;
        try {
            const answer = await api.write(scope, request(values));
            const latest = await reload(leadId);
            const known = change?.(values);
            updateLists(latest ?? known?.after, known?.before);
            result = { kind: 'saved', answer, latest };
        } catch (error) {
            if (!(error instanceof ApiError)) throw error;
            const offline = error.code === 'network' && wasOffline && !navigator.onLine;
            let latest: LeadDetail | null = null;
            if (isOutdated(error) && !offline) {
                latest = await reload(leadId);
                // A list that never had the lead needs to know how it was, to take it in.
                updateLists(latest, change?.(values).before);
            } else if (error.code === 'forbidden') {
                // Every answer about leads says who may change them. Nothing waits for it: the session may find another
                // role and open the workspace anew. After any other refusal nothing has changed.
                updateLists(null);
                if (leadId !== undefined) void cache.invalidate(leadKeys.record(leadId));
            }
            result = { kind: 'failed', error, offline, latest };
        }
        return session.isCurrent(scope) ? result : { kind: 'left' };
    }

    const { mutateAsync, isPending } = useMutation({ mutationFn: write, ...(mutationKey && { mutationKey }) });
    return { run: mutateAsync, isPending };
}

const pathOf = (id: string) => `/pipeline/${encodeURIComponent(id)}` as const;

export const useCreateLead = () =>
    useWrite({
        request: (body: LeadInput) => ({ method: 'POST', path: '/pipeline', body, schema: createdLead }),
    });

export const useUpdateLead = (id: string) =>
    useWrite({
        request: (body: LeadInput & { version: number }) => ({ method: 'PATCH', path: pathOf(id), body, schema: done }),
        leadOf: () => id,
    });

/** For any lead. While it runs, `useMoves` has it. */
export const useMoveLead = () =>
    useWrite({
        request: ({ lead: { id, version }, stage }: Move) => ({
            method: 'POST',
            path: `${pathOf(id)}/stage`,
            body: { stage, version },
            schema: done,
        }),
        leadOf: ({ lead }) => lead.id,
        change: (move) => ({ before: move.lead, after: moved(move) }),
        mutationKey: moveKey(useWorkspace().scope),
    });
