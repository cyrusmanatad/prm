import { Outlet, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, type ComponentProps } from 'react';
import { AppShell } from '../layouts/app-shell';
import type { ShellData, ShellWorkspace } from '../layouts/types';
import { PrototypePanel } from '../panel/prototype-panel';
import { setPlanFull } from '../mock/store';
import { listLeads, listRegistrations, listSearch, parseFilters } from '../screens/leads/model';
import { programmeName, findProgramme } from './programme-names';
import { partSearch } from '../screens/programme/model';
import { stageName } from '../screens/shared/events';
import { clock, workspaces } from '../mock/workspaces';
import { CreateDialogHost } from './create-dialog-host';
import { creatingFor, openCreating } from './create-dialog';
import { AppLink } from './app-link';
import { aboutLead, areaSearch } from './area-search';
import { MessageHost } from './message-host';
import { arriveAt } from './messages';
import { recentVisits, rememberVisit } from './recent';
import { areasFor, createActions, findArea, phoneTabs, SETTINGS } from './navigation';
import { arriveInTrail } from './trail';
import { useDesk } from './use-desk';
import { useRecordName } from './use-areas';
import { usePlace } from './use-place';
import { parseSearch, viewHref, type Experience, type ViewSearch } from './view';

const KINDS: Record<Experience, string> = { partner: 'Partner', brand: 'Brand', professional: 'Professional' };

/** Gives the shell its data and keeps title, accent and focus in step with the address. */
export function ExperienceFrame() {
    const place = usePlace();
    const { experience, search, view, workspace, area, record, href } = place;
    const { store, records, plan, programmeStore, programme, registrations } = useDesk();
    const brand = experience === 'brand';
    const leadArea = experience === 'professional' ? 'clients' : 'leads';
    const name =
        area.id === leadArea &&
        (brand
            ? registrations.find(({ id }) => id === record)?.display_name
            : records.leads.find(({ id }) => id === record)?.brand_name);
    const ownName = useRecordName();
    const title = name || ownName || (record && programmeName(programme, area.id, record)) || place.title;
    const { history } = useRouter();
    const filters: Record<string, unknown> = useSearch({ strict: false });
    const navigate = useNavigate();
    const go = (address: string) => {
        const creating = creatingFor(address);
        if (creating) openCreating(creating);
        else history.push(address);
    };
    /** Changes the view and leaves the filters of a list as they are. */
    const change = (next: ViewSearch) => {
        void navigate({
            to: '.',
            search: {
                ...parseSearch({ ...search, ...next }),
                ...areaSearch(filters),
                ...partSearch(filters),
                ...aboutLead(filters),
                ...(record ? {} : listSearch(filters)),
            },
            replace: true,
            resetScroll: false,
        });
    };

    useLayoutEffect(() => {
        document.documentElement.dataset.appearance = view.accent;
        return () => {
            delete document.documentElement.dataset.appearance;
        };
    }, [view.accent]);

    const page = `/${experience}/${area.id}`;
    // To edit a record is a page of its own, and the parts of a list are not. Lists in the navigation, as Payments of
    // Money, are pages.
    const { part } = areaSearch(filters);
    const listPart = !record && place.part ? `/${place.part.id}` : '';
    const path = `${page}/${record ?? ''}/${workspace.id}${record && part ? `/${part}` : ''}${listPart}`;
    const lastPath = useRef<string>(undefined);
    const lastRecord = useRef<string>(undefined);
    const { href: address, state: entry } = history.location;
    useEffect(() => arriveInTrail(entry.__TSR_index, address), [entry.__TSR_index, address]);
    useEffect(() => {
        document.title = `${title} · ${workspace.name} · WeavDash prototype`;
        // A new page starts at its heading, for screen readers and the keyboard. The first page starts at the top. A
        // list that was left for one of its records goes on at that record.
        if (lastPath.current !== undefined && lastPath.current !== path) {
            const row =
                lastPath.current === `${page}/${lastRecord.current}/${workspace.id}` &&
                document.querySelector<HTMLElement>(`#main [data-lead="${lastRecord.current}"] a`);
            (row || document.querySelector<HTMLElement>('#main h1'))?.focus({ preventScroll: true });
        }
        lastPath.current = path;
        lastRecord.current = record;
        arriveAt(path);
    }, [path, page, record, title, workspace.id, workspace.name]);
    const { listLabel, part: areaPart, allowed } = place;
    useEffect(() => {
        if (record === 'new' || !allowed) return;
        rememberVisit(workspace.id, {
            key: path,
            href: address,
            label: title,
            // Where it belongs, as the menu shows it beside the name.
            note: record ? listLabel : areaPart ? area.label : undefined,
            area: area.id,
        });
    }, [path, address, title, record, allowed, listLabel, areaPart, area.id, area.label, workspace.id]);

    const full = plan?.full ?? false;
    useEffect(() => setPlanFull(full), [full]);
    // The address loses the trouble once it has happened, so that the panel stays true.
    useEffect(() => {
        const trouble = view.save === 'works' ? null : view.save;
        for (const desk of [store, programmeStore]) desk?.arm(trouble, () => change({ save: 'works' }));
    });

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
        destinations: areasFor(experience, view.role).map(({ id, label, icon, parts }) => ({
            id,
            label,
            icon,
            href: href(id),
            parts: parts?.map((part) => ({
                id: part.id,
                label: part.label,
                href: withPart(href(id), part.part),
            })),
        })),
        tabs: phoneTabs(experience),
        settings: { id: SETTINGS.id, label: SETTINGS.label, icon: SETTINGS.icon, href: href(SETTINGS.id) },
        current: area.id,
        currentPart: place.part?.id,
        recent: recentVisits(workspace.id, path).map((visit) => ({
            id: `recent-${visit.key}`,
            label: visit.label,
            note: visit.note,
            href: visit.href,
            icon: findArea(experience, visit.area)?.icon,
        })),
        page: record
            ? {
                  title,
                  parent: { label: place.listLabel, href: place.listHref },
              }
            : { title },
        create: (place.canWrite ? createActions(experience, view.role) : []).map((action) => ({
            ...action,
            href: href(`${action.area}/new`),
        })),
        account: place.account,
        signOutHref: '/',
        alsoFinds: place.suspended ? [] : findProgramme(programme, experience, workspace.id, href),
        find: place.suspended
            ? undefined
            : {
                  label: leadArea === 'clients' ? 'Clients' : 'Leads',
                  // GET /pipeline?q= and GET /brand/lead-registrations?q=
                  search: (q) => {
                      const all = { ...parseFilters({}, brand), q };
                      const rows = brand
                          ? listRegistrations(registrations, all, clock).rows.map((row) => ({
                                id: row.id,
                                label: row.display_name,
                                note: `${stageName(row.stage)}, ${row.partner_name}`,
                            }))
                          : listLeads(records.leads, all, clock).rows.map((row) => ({
                                id: row.id,
                                label: row.brand_name,
                                note: stageName(row.stage),
                            }));
                      return rows.map((row) => ({ ...row, href: href(`${leadArea}/${row.id}`) }));
                  },
              },
    };

    return (
        <div className="flex min-h-dvh flex-col md:[--shell-top:2.5rem]">
            <div className="flex-1">
                <AppShell data={data} navigation={view.nav} Link={ShellLink} onNavigate={go}>
                    <MessageHost />
                    <Outlet />
                    {!brand && <CreateDialogHost />}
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

const withPart = (address: string, part?: string) =>
    part ? `${address}${address.includes('?') ? '&' : '?'}part=${part}` : address;

/** The way from a record to its list goes back to the list as it was left. Every other link goes on. */
function ShellLink(props: ComponentProps<typeof AppLink>) {
    const { record, listHref } = usePlace();
    return <AppLink back={record !== undefined && props.href === listHref} {...props} />;
}
