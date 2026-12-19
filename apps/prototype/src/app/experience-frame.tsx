import { Outlet, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { AppShell } from '../layouts/app-shell';
import type { ShellData, ShellWorkspace } from '../layouts/types';
import { workspaces } from '../mock/workspaces';
import { PrototypePanel } from '../panel/prototype-panel';
import { AppLink } from './app-link';
import { areasFor, createActions, phoneTabs, SETTINGS } from './navigation';
import { usePlace } from './use-place';
import { parseSearch, viewHref, type Experience, type ViewSearch } from './view';

const KINDS: Record<Experience, string> = { partner: 'Partner', brand: 'Brand', professional: 'Professional' };

/** Gives the shell its data and keeps title, accent and focus in step with the address. */
export function ExperienceFrame() {
    const place = usePlace();
    const { experience, search, view, workspace, area, record, title, href } = place;
    const { history } = useRouter();
    const navigate = useNavigate();
    const go = (address: string) => history.push(address);

    useLayoutEffect(() => {
        document.documentElement.dataset.appearance = view.accent;
        return () => {
            delete document.documentElement.dataset.appearance;
        };
    }, [view.accent]);

    const path = `/${experience}/${area.id}/${record ?? ''}/${workspace.id}`;
    const lastPath = useRef<string>(undefined);
    useEffect(() => {
        document.title = `${title} · ${workspace.name} · WeavDash prototype`;
        // A new page starts at its heading, for screen readers and the keyboard. The first page starts at the top.
        if (lastPath.current !== undefined && lastPath.current !== path) {
            document.querySelector<HTMLElement>('#main h1')?.focus({ preventScroll: true });
        }
        lastPath.current = path;
    }, [path, title, workspace.name]);

    const shellWorkspace = ({ id, name, experience: kind }: (typeof workspaces)[number]): ShellWorkspace => {
        const first = workspaces.find((other) => other.experience === kind);
        return {
            id,
            name,
            kind: KINDS[kind],
            // `undefined` overrides the workspace of this view; the first one of an experience needs no parameter.
            href: viewHref(`/${kind}/home`, { ...search, workspace: id === first?.id ? undefined : id }),
        };
    };

    const data: ShellData = {
        workspace: shellWorkspace(workspace),
        workspaces: workspaces.map(shellWorkspace),
        destinations: areasFor(experience, view.role).map(({ id, label, icon }) => ({
            id,
            label,
            icon,
            href: href(id),
        })),
        tabs: phoneTabs(experience),
        settings: { ...SETTINGS, href: href(SETTINGS.id) },
        current: area.id,
        page: record ? { title, parent: { label: area.label, href: href(area.id) } } : { title },
        create: (place.canWrite ? createActions(experience, view.role) : []).map((action) => ({
            ...action,
            href: href(`${action.area}/new`),
        })),
        account: place.account,
        signOutHref: '/',
    };

    const change = (next: ViewSearch) =>
        void navigate({ to: '.', search: parseSearch({ ...search, ...next }), replace: true, resetScroll: false });

    return (
        <div className="flex min-h-dvh flex-col md:[--shell-top:2.5rem]">
            <div className="flex-1">
                <AppShell data={data} navigation={view.nav} Link={AppLink} onNavigate={go}>
                    <Outlet />
                </AppShell>
            </div>
            <PrototypePanel
                experience={experience}
                search={search}
                onExperience={(value) => go(viewHref(`/${value}/home`, { ...search, workspace: undefined }))}
                onChange={change}
            />
        </div>
    );
}
