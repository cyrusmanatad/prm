/** The pages and records visited lately, newest first, by workspace. Kept for this visit only, as a history would be. */
export interface Visit {
    /** The page, without its filters: a list is one visit however it was filtered. */
    key: string;
    href: string;
    label: string;
    note?: string;
    area: string;
}

const KEPT = 6;
const visits = new Map<string, Visit[]>();

export function rememberVisit(workspace: string, visit: Visit) {
    const others = (visits.get(workspace) ?? []).filter(({ key }) => key !== visit.key);
    visits.set(workspace, [visit, ...others].slice(0, KEPT));
}

/** Without the page that is open: going there leads nowhere. */
export const recentVisits = (workspace: string, here: string) =>
    (visits.get(workspace) ?? []).filter(({ key }) => key !== here).slice(0, KEPT - 1);
