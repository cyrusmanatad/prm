import type { WorkspaceScope } from '../../../lib/http/scope';
import type { LeadSearch } from './search';

const last = new WeakMap<WorkspaceScope, LeadSearch>();

/** Remembers how the list was left, for the way back from a lead. Only in memory, and gone with the visit. */
export const leaveList = (scope: WorkspaceScope, search: LeadSearch) => void last.set(scope, search);
export const lastList = (scope: WorkspaceScope): LeadSearch => last.get(scope) ?? {};
