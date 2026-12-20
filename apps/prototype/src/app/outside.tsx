import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { storeOf } from '../mock/store';
import { workspaces } from '../mock/workspaces';
import { PrototypePanel } from '../panel/prototype-panel';
import { parseSearch, viewHref, viewOf, type Experience, type ViewKey, type ViewSearch } from './view';

type Creator = Exclude<Experience, 'brand'>;

/** The workspace and the view behind a page that stands outside the shell, with the same records. */
export function useOutside() {
    const params: { experience?: string } = useParams({ strict: false });
    const search = parseSearch(useSearch({ strict: false }));
    const experience = params.experience as Creator;
    const own = workspaces.filter((workspace) => workspace.experience === experience);
    const workspace = own.find(({ id }) => id === search.workspace) ?? own[0]!;
    const view = viewOf(search);
    const store = storeOf(workspace.id, experience, view.data);
    const records = useSyncExternalStore(store.subscribe, store.get);
    return {
        experience,
        search,
        workspace,
        view,
        store,
        records,
        href: (path: string) => viewHref(path, search),
    };
}

/** A page without the shell, under the controls of the prototype. It names itself and keeps the armed trouble. */
export function OutsideFrame({
    name,
    title,
    keys,
    back,
    children,
}: {
    /** What the page is, for the controls: "The client’s page". */
    name: string;
    /** The title of the page in the browser. */
    title: string;
    /** What can be changed here. */
    keys: ViewKey[];
    back: string;
    children: ReactNode;
}) {
    const { experience, search, view, store, href } = useOutside();
    const navigate = useNavigate();
    const change = (next: ViewSearch) =>
        void navigate({
            to: '.',
            search: parseSearch({ ...search, ...next }),
            replace: true,
            resetScroll: false,
        });
    useEffect(() => {
        store.arm(view.save === 'works' ? null : view.save, () => change({ save: 'works' }));
    });
    useEffect(() => {
        document.title = `${title} · WeavDash prototype`;
        // The shell is gone, so a page that was opened by a link starts at its heading.
        if (document.activeElement === document.body)
            document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }, [title]);
    return (
        <div className="flex min-h-dvh flex-col md:[--shell-top:2.5rem]">
            <div className="flex-1">{children}</div>
            <PrototypePanel
                experience={experience}
                search={search}
                onExperience={() => undefined}
                onChange={change}
                outside={{ name, keys, back: { text: 'to the workspace', href: href(back) } }}
            />
        </div>
    );
}
