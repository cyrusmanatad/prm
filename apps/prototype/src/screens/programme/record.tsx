import { cn } from '@weavdash/ui/cn';
import { Button } from '@weavdash/ui/button';
import { useEffect, useRef, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { ROW, THREAD } from '../leads/history';
import { Loop } from '../shared/thread';
import type { Tab } from './model';
import type { Task } from './news';

export interface Part {
    id: Tab;
    label: string;
    /** How many records it has, beside its name. */
    count?: number;
    /** Something in it waits for this side. */
    waits?: boolean;
    content: ReactNode;
}

const partId = (id: Tab) => `part-${id}`;

/**
 * The parts of one partnership, for either side. Two directions to compare: each part on its own, with the address of
 * an own page, or all of them below each other with links that jump there.
 */
export function RecordParts({
    layout,
    parts,
    tab,
    hrefOf,
    name,
}: {
    layout: 'tabs' | 'page';
    parts: Part[];
    /** The one that the address asks for. */
    tab: Tab;
    hrefOf: (tab: Tab) => string;
    name: string;
}) {
    const current = parts.find(({ id }) => id === tab) ?? parts[0]!;
    const nav = useRef<HTMLElement>(null);
    const start = useRef(tab);
    const page = layout === 'page';
    const jump = (id: Tab) => {
        const title = document.getElementById(partId(id));
        title?.scrollIntoView({ block: 'start' });
        title?.focus({ preventScroll: true });
    };
    // An address with a part opens the page there.
    useEffect(() => {
        if (page && start.current !== 'overview') jump(start.current);
    }, [page]);
    // The current part is in view, also when the parts do not fit beside each other.
    useEffect(() => {
        const list = nav.current?.querySelector('ul');
        const link = nav.current?.querySelector<HTMLElement>('[aria-current]');
        if (list && link) list.scrollLeft = link.offsetLeft - 16;
    }, [current.id]);

    return (
        <>
            <nav
                ref={nav}
                aria-label={`Parts of ${name}`}
                className={cn(
                    'mb-6',
                    page && 'sticky top-14 z-10 -mx-4 bg-background/95 px-4 md:top-(--part-top,6.5rem)',
                )}
            >
                <ul className="relative flex gap-5 overflow-x-auto border-b border-border [scrollbar-width:thin]">
                    {parts.map(({ id, label, count, waits }) => (
                        <li key={id}>
                            <AppLink
                                href={hrefOf(id)}
                                aria-current={!page && id === current.id ? 'page' : undefined}
                                onClick={(event) => {
                                    if (!page) return;
                                    event.preventDefault();
                                    jump(id);
                                }}
                                className={cn(
                                    'inline-flex min-h-control min-w-control items-center justify-center gap-1.5 px-0.5 pb-0.5 text-sm font-semibold whitespace-nowrap text-foreground-soft -outline-offset-2 transition-colors hover:text-primary',
                                    'aria-[current]:border-b-2 aria-[current]:border-primary aria-[current]:pb-0 aria-[current]:text-primary',
                                )}
                            >
                                {label}
                                {count !== undefined && (
                                    <span className="font-normal text-foreground-muted tabular-nums">{count}</span>
                                )}
                                {waits && (
                                    <>
                                        <span
                                            aria-hidden="true"
                                            className="size-2 rounded-full bg-primary forced-colors:bg-[Highlight]"
                                        />
                                        <span className="sr-only">, something waits here</span>
                                    </>
                                )}
                            </AppLink>
                        </li>
                    ))}
                </ul>
            </nav>
            {page ? (
                <div className="flex flex-col gap-12">
                    {parts.map(({ id, label, content }) => (
                        <section key={id} aria-labelledby={partId(id)} className="min-w-0">
                            <h2
                                id={partId(id)}
                                tabIndex={-1}
                                className={cn(
                                    'mb-4 scroll-mt-28 rounded-sm md:scroll-mt-40',
                                    id === 'overview' && 'sr-only',
                                )}
                            >
                                {label}
                            </h2>
                            {content}
                        </section>
                    ))}
                </div>
            ) : (
                // The name of the part is the heading for screen readers; on the screen the link above shows it.
                <section key={current.id} aria-labelledby={partId(current.id)}>
                    <h2 id={partId(current.id)} tabIndex={-1} className="sr-only">
                        {current.label}
                    </h2>
                    {current.content}
                </section>
            )}
        </>
    );
}

/** What waits in this partnership, above its history and on the same thread. */
export function Waiting({
    tasks,
    title,
    nothing,
    hrefOf,
    acts,
}: {
    tasks: Task[];
    title: string;
    nothing: string;
    hrefOf: (task: Task) => string;
    /** Otherwise the steps only open what they are about. */
    acts: boolean;
}) {
    return (
        <section aria-labelledby="waiting" className="relative border-b border-border bg-background/60 pt-4 pb-3">
            <span aria-hidden="true" className={cn('absolute top-10 bottom-0 ml-px w-0.5 bg-progress', THREAD)} />
            <h3 id="waiting" className="pb-1 pl-14 font-sans text-sm text-foreground-soft sm:pl-16 lg:pl-46">
                {title}
            </h3>
            {tasks.length ? (
                <ul>
                    {tasks.map((task) => (
                        <li key={task.id} className={cn(ROW, 'items-center py-2')}>
                            <p className="hidden text-right text-sm font-semibold lg:block">Now</p>
                            <Loop />
                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                                <div className="min-w-0 flex-1 basis-48">
                                    <p className="font-semibold wrap-anywhere">{task.title}</p>
                                    <p className="text-sm wrap-anywhere text-foreground-soft">{task.detail}</p>
                                </div>
                                <Button asChild variant="secondary">
                                    <AppLink
                                        href={hrefOf(task)}
                                        aria-label={`${acts ? task.step : 'Open'}: ${task.title}`}
                                    >
                                        {acts ? task.step : 'Open'}
                                    </AppLink>
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className={cn(ROW, 'items-center py-1')}>
                    <span className="hidden lg:block" />
                    <Loop />
                    <p className="text-sm text-foreground-soft">{nothing}</p>
                </div>
            )}
        </section>
    );
}
