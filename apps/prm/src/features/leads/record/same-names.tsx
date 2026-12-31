import { queryOptions, type UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { TextLink } from '@weavdash/ui/link';
import { Status } from '@weavdash/ui/status';
import { dayAndTime } from '../../../lib/format';
import type { ApiClient } from '../../../lib/http/client';
import { workspaceQuery } from '../../../lib/http/queries';
import type { WorkspaceScope } from '../../../lib/http/scope';
import { useWorkspace } from '../../../lib/session/context';
import { leadKeys } from '../api/queries';
import { leadList, type LeadList } from '../api/schemas.ts';
import { plain } from '../lib/plain-name';
import { stageName } from '../lib/stage-name';
import type { Words } from '../lib/words';

/** Leads with exactly this name, the newest first. Laravel searches for a part of the name. */
export const sameNamesQuery = (api: ApiClient, scope: WorkspaceScope, name: string) =>
    queryOptions({
        ...workspaceQuery(api, scope, [...leadKeys.lists, 'same-name', name], {
            path: '/pipeline',
            query: { q: name, sort: 'added' },
            schema: leadList,
        }),
        staleTime: 0,
        select: ({ entries }: LeadList) => entries.filter((lead) => plain(lead.brand_name) === plain(name)),
    });

/** Under the name of a new lead: that one with this name was sent before, from a form that was left. */
export function NameOnItsWay({ name }: { name: string | undefined }) {
    const text = name === undefined ? '' : `${name} is still being added.`;
    return (
        <>
            <Status>{text}</Status>
            {text && <p className="mt-1 text-sm wrap-anywhere text-foreground-soft">{text}</p>}
        </>
    );
}

/** Under the name of a new lead: that the name is taken. Two leads may have the same name, so it is only said. */
export function NameTaken({
    lead,
    words,
    onOpen,
}: {
    lead: LeadList['entries'][number] | undefined;
    words: Words;
    onOpen: () => void;
}) {
    const { id: workspaceId } = useWorkspace();
    const text = `There is already a ${words.one} with this name.`;
    return (
        <>
            <Status>{lead ? text : ''}</Status>
            {lead && (
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-foreground-soft">
                    {text} You can add another.
                    <TextLink asChild className="inline-flex min-h-control min-w-0 items-center wrap-anywhere">
                        <Link
                            to="/w/$workspaceId/leads/$leadId"
                            params={{ workspaceId, leadId: lead.id }}
                            onClick={onOpen}
                        >
                            Open {lead.brand_name}
                        </Link>
                    </TextLink>
                </p>
            )}
        </>
    );
}

/** After an unclear result: whether a lead with the name is there. The person decides what that means. */
export function SameNames({
    query,
    words,
    onOpen,
}: {
    query: UseQueryResult<LeadList['entries']>;
    words: Words;
    onOpen: () => void;
}) {
    const { id: workspaceId } = useWorkspace();
    const { data, dataUpdatedAt, error, isFetching, refetch } = query;
    const now = new Date(dataUpdatedAt);
    return (
        <div className="text-sm">
            <div role="status">
                {isFetching ? (
                    <p>Checking…</p>
                ) : error || !data ? (
                    <p>The check did not work either.</p>
                ) : data.length === 0 ? (
                    <p>No {words.one} with this name is there now.</p>
                ) : (
                    <>
                        <p>With this name there is now:</p>
                        <ul>
                            {data.map((lead) => (
                                <li key={lead.id} className="flex flex-wrap items-center gap-x-2">
                                    <TextLink asChild className="inline-flex min-h-control items-center">
                                        <Link
                                            to="/w/$workspaceId/leads/$leadId"
                                            params={{ workspaceId, leadId: lead.id }}
                                            onClick={onOpen}
                                        >
                                            {lead.brand_name}
                                        </Link>
                                    </TextLink>
                                    <span>
                                        {stageName(lead.stage)}, last activity{' '}
                                        {dayAndTime(new Date(lead.last_activity_at), now)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
            <Button variant="secondary" className="mt-2" pending={isFetching} onClick={() => void refetch()}>
                Check again
            </Button>
        </div>
    );
}
