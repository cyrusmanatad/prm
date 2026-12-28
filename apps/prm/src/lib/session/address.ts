const WORKSPACE_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const IN_WORKSPACE = /^\/w\/([^/]+)/;
/** Choices of a list. Anything else, such as the text searched for, can name a person: it stays out of the address. */
const KEPT = ['view', 'stage', 'due', 'sort', 'direction'];

/** Laravel refuses any other form, so it is not asked about one. */
export const isWorkspaceId = (text: string): boolean => WORKSPACE_ID.test(text);

/** The workspace that a path names, or null. It can be malformed. */
export const workspaceInAddress = (pathname: string): string | null => IN_WORKSPACE.exec(pathname)?.[1] ?? null;

/**
 * Where to go on after signing in, or null. Only a page inside a workspace of this app is accepted. The address is read
 * as the browser reads it, and that reading is returned: `/\host`, `//host`, a line break and `/w/<id>/../..` lead elsewhere.
 * The next person or a log of the server may see it, so only harmless filters are kept.
 */
export function safeReturnPath(address: string): string | null {
    const here = 'https://this-app.invalid';
    let url: URL;
    try {
        url = new URL(address, here);
    } catch {
        return null;
    }
    const workspaceId = workspaceInAddress(url.pathname);
    // An address that names a host is refused even if it is this one: nobody needs it.
    if (!address.startsWith('/w/') || url.origin !== here || !workspaceId || !isWorkspaceId(workspaceId)) return null;
    for (const name of [...url.searchParams.keys()]) if (!KEPT.includes(name)) url.searchParams.delete(name);
    return url.pathname + url.search;
}
