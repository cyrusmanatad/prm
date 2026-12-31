import type { ActiveWorkspace } from '../../composables/usePortalContext';
import { portalExperience } from '../../composables/usePortalContext';
import { activePortalHref, isUnavailable, portalNavigation, portalPath } from './portalNavigation';

export interface RecentPage {
    /** The page without its filters: a list is one page however it was filtered. */
    key: string;
    /** The address as it was left. */
    href: string;
    label: string;
    /** The destination it belongs to, if that is another page. */
    note?: string;
}

const SHOWN = 6;
/** Newest first, with the open page. In memory only, because the names are private. */
let pages: RecentPage[] = [];
let open = '';
let owner = '';

export function clearRecentPages(): void {
    pages = [];
    open = '';
    owner = '';
}

/** Without the open page. */
export const recentPages = (): RecentPage[] => pages.filter(({ key }) => key !== open).slice(0, SHOWN);

/** An error in place of a page is no page to go back to. The pages before it stay. */
export function rememberError(): void {
    open = '';
}

/** Remembers a portal page of the selected workspace. Any other page, or another workspace, forgets the names. */
export function rememberPage(workspace: ActiveWorkspace | null | undefined, url: string, heading: string): void {
    const experience = portalExperience(workspace);
    const active = experience && activePortalHref(experience, url);
    if (!experience || !active) return clearRecentPages();

    const from = [workspace?.name, experience, workspace?.role].join('\n');
    if (from !== owner) clearRecentPages();
    owner = from;

    const destination = portalNavigation[experience]
        .flatMap((group) => group.items)
        .find((item) => !isUnavailable(item) && item.href === active)!.label;
    const itself = portalPath(experience, url) === active || !heading || heading === destination;
    const address = new URL(url, 'http://portal.invalid');
    // Going back must not start a new lead.
    address.searchParams.delete('create');
    const page: RecentPage = {
        key: itself ? active : address.pathname,
        href: address.pathname + address.search,
        label: itself ? destination : heading,
        ...(itself ? {} : { note: destination }),
    };
    open = page.key;
    pages = [page, ...pages.filter(({ key }) => key !== page.key)].slice(0, SHOWN + 1);
}
