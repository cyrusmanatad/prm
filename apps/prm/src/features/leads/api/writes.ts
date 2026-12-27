import { useMutation } from '@tanstack/react-query';
import { ApiError } from '../../../lib/errors/api-error';
import type { WriteRequest } from '../../../lib/http/client';
import { scopedCache } from '../../../lib/http/queries';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { done } from '../../../lib/contracts/shared.ts';
import { leadKeys, leadQuery } from './queries';
import { createdLead, type LeadDetail, type LeadStage } from './schemas.ts';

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

/**
 * One write in the workspace of the screen. An answer brings no new version, so the lead is loaded again after a
 * success, and also when the lead on the screen turned out to be old. A write is never repeated here.
 */
function useWrite<Values, Answer>(leadId: string | null, request: (values: Values) => WriteRequest<Answer>) {
    const { api, session, queryClient } = useServices();
    const { scope } = useWorkspace();
    const cache = scopedCache(queryClient, session, scope);

    async function reload(): Promise<LeadDetail | null> {
        if (leadId === null || !session.isCurrent(scope)) return null;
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

    async function write(values: Values): Promise<WriteResult<Answer>> {
        const wasOffline = !navigator.onLine;
        let result: WriteResult<Answer>;
        try {
            const answer = await api.write(scope, request(values));
            void cache.invalidate(leadKeys.lists);
            result = { kind: 'saved', answer, latest: await reload() };
        } catch (error) {
            if (!(error instanceof ApiError)) throw error;
            const offline = error.code === 'network' && wasOffline && !navigator.onLine;
            const isOld = ['version_conflict', 'not_found'].includes(error.code) || error.isOutcomeUnknown;
            if (error.isOutcomeUnknown) void cache.invalidate(leadKeys.lists);
            result = { kind: 'failed', error, offline, latest: isOld && !offline ? await reload() : null };
        }
        return session.isCurrent(scope) ? result : { kind: 'left' };
    }

    const { mutateAsync, isPending } = useMutation({ mutationFn: write });
    return { run: mutateAsync, isPending };
}

export const useCreateLead = () =>
    useWrite(null, (body: LeadInput) => ({ method: 'POST', path: '/pipeline', body, schema: createdLead }));

export const useUpdateLead = (id: string) =>
    useWrite(id, (body: LeadInput & { version: number }) => ({
        method: 'PATCH',
        path: `/pipeline/${encodeURIComponent(id)}`,
        body,
        schema: done,
    }));

export const useMoveLead = (id: string) =>
    useWrite(id, (body: { stage: LeadStage; version: number }) => ({
        method: 'POST',
        path: `/pipeline/${encodeURIComponent(id)}/stage`,
        body,
        schema: done,
    }));
