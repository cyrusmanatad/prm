/** A page that was visited lately. Kept in memory only, and gone with the visit of the workspace: its names are private. */
export interface Visit {
    /** The page without its filters: a list is one visit however it was filtered. */
    path: string;
    /** The address as it was left. */
    href: string;
    /** The filters of that address. */
    search: object;
    label: string;
    /** The destination it belongs to, if that is another page. */
    note?: string | undefined;
}

const KEPT = 6;
const visits = new Map<string, Visit[]>();

export function rememberVisit(workspaceId: string, visit: Visit) {
    const others = (visits.get(workspaceId) ?? []).filter(({ path }) => path !== visit.path);
    visits.set(workspaceId, [visit, ...others].slice(0, KEPT));
}

export const clearVisits = () => visits.clear();

/** Newest first, without the page that is open. */
export const recentVisits = (workspaceId: string, here: string): Visit[] =>
    (visits.get(workspaceId) ?? []).filter(({ path }) => path !== here);
