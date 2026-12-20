import { useParams, useRouterState, useSearch } from '@tanstack/react-router';
import { account, workspaces } from '../mock/workspaces';
import { areasFor, canWrite, createActions, findArea, SETTINGS } from './navigation';
import { backTo } from './trail';
import { isView, viewHref, viewOf, type Experience } from './view';

/** Where the address points: the workspace, the page and the view, with the links that belong to them. */
export function usePlace() {
    const params: { experience?: string; area?: string; record?: string } = useParams({ strict: false });
    const search = useSearch({ from: '/$experience' });
    const index = useRouterState({ select: ({ location }) => location.state.__TSR_index });
    const experience = params.experience as Experience;
    const view = viewOf(search);
    const own = workspaces.filter((workspace) => workspace.experience === experience);
    const workspace = own.find(({ id }) => id === search.workspace) ?? own[0]!;
    const area = findArea(experience, params.area ?? 'home') ?? SETTINGS;
    const record = params.record;
    // Laravel refuses a suspended workspace completely (WorkspaceContext). A Professional whose subscription has ended
    // still reads its records.
    const paused = view.state === 'paused';
    const suspended = paused && experience !== 'professional';
    const ended = paused && experience === 'professional';
    const href = (page: string, about?: { lead: string }) => {
        const address = viewHref(`/${experience}/${page}`, search);
        return about ? `${address}${address.includes('?') ? '&' : '?'}lead=${encodeURIComponent(about.lead)}` : address;
    };
    const roleWrites = canWrite(experience, view.role);
    return {
        experience,
        search,
        view,
        workspace,
        area,
        record,
        account,
        allowed: area === SETTINGS || areasFor(experience, view.role).includes(area),
        suspended,
        ended,
        roleWrites,
        canWrite: !paused && roleWrites,
        /** Adding is a page of its own, so its address must refuse what the menu does not offer. */
        mayAdd: !paused && createActions(experience, view.role).some((action) => action.area === area.id),
        /** The frame replaces the name of a record by the one in its data. */
        title: record === 'new' ? newName(experience, area.id) : record ? recordName(record) : area.label,
        /** The address of a page in this workspace and view. */
        href,
        /** The list of this area as it was left, with its filters. Use it with `back`. */
        listHref:
            backTo(index, (visited) => isView(visited, `/${experience}/${area.id}`, search))?.href ?? href(area.id),
    };
}

const newName = (experience: Experience, area: string) =>
    createActions(experience, 'owner').find((action) => action.area === area)?.label ?? 'New';

/** For a record without data: the address is all there is to name it. */
const recordName = (record: string) =>
    record
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
