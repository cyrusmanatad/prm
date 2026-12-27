import type { ApiClient } from '../../../lib/http/client';
import { workspaceQuery } from '../../../lib/http/queries';
import type { WorkspaceScope } from '../../../lib/http/scope';
import type { LeadSearch } from '../lib/search';
import { leadRecord } from './schemas.ts';

/** Keys below the workspace. `all` covers every list and every lead. */
export const leadKeys = {
    all: ['leads'],
    lists: ['leads', 'list'],
    list: (search: LeadSearch) => ['leads', 'list', search],
    record: (id: string) => ['leads', 'record', id],
} as const;

export const leadQuery = (api: ApiClient, scope: WorkspaceScope, id: string) =>
    workspaceQuery(api, scope, leadKeys.record(id), {
        path: `/pipeline/${encodeURIComponent(id)}`,
        schema: leadRecord,
    });
