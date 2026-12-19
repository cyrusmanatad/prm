import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { afterDraw } from '../../app/save';
import { greeting, longDay } from '../shared/format';
import type { HomeModel, QueueItem } from './model';
import { HubPart, LimitNote, Notes, Part, Recent, Relationships, StageCloth, StageList } from './parts';
import { ReadOnlyNote } from '../shared/read-only-note';
import { TextLink } from '../shared/text-link';
import { focusRow, Queue } from './queue';
import { FailedHome, FirstSteps, LoadingHome } from './states';

export interface HomeProps {
    direction: 'queue' | 'balanced';
    status: 'ready' | 'loading' | 'error';
    /** Why nothing can be changed, if so: one for each reason. */
    readOnly: { title: string; text: string; paused?: boolean }[];
    firstName: string;
    now: Date;
    /** Builds Home without the items that were finished a moment ago. */
    build: (removed: ReadonlySet<string>) => HomeModel;
    /** Finishes a reminder or moves an item to a later day. Resolves with whether it worked, and says it itself. */
    onFinish: (item: QueueItem) => Promise<boolean>;
    onMove: (item: QueueItem, days: number) => Promise<boolean>;
    onExport: (name: string) => void;
    onRetry: () => void;
}

export function Home({ status, readOnly, onRetry, ...props }: HomeProps) {
    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-9 lg:px-8">
            {readOnly.map((reason) => (
                <ReadOnlyNote key={reason.title} {...reason} />
            ))}
            {status === 'loading' && <LoadingHome />}
            {status === 'error' && <FailedHome onRetry={onRetry} />}
            {status === 'ready' && <ReadyHome {...props} />}
        </div>
    );
}

function ReadyHome({
    direction,
    firstName,
    now,
    build,
    onFinish,
    onMove,
    onExport,
}: Omit<HomeProps, 'status' | 'readOnly' | 'onRetry'>) {
    /** Finished here and not yet saved. They go away at once and come back if that fails. */
    const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
    const heading = useRef<HTMLHeadingElement>(null);
    const model = build(removed);

    /** The row that follows, so that the focus can go there when this one is gone. */
    function after(id: string) {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-queue-item]')];
        return rows[rows.findIndex((row) => row.dataset.queueItem === id) + 1]?.dataset.queueItem;
    }

    async function finish(item: QueueItem) {
        const next = after(item.id);
        flushSync(() => setRemoved((ids) => new Set([...ids, item.id])));
        if (!focusRow(next)) heading.current?.focus();
        await onFinish(item);
        // Saved or not, the records now say whether the row is there.
        setRemoved((ids) => new Set([...ids].filter((id) => id !== item.id)));
    }

    async function move(item: QueueItem, days: number) {
        const next = after(item.id);
        await onMove(item, days);
        afterDraw(() => {
            // It can still be due within a day, in its new place.
            if (document.activeElement === document.body && !focusRow(next)) heading.current?.focus();
        });
    }

    const above = model.limit && <LimitNote limit={model.limit} />;
    const parts = {
        model,
        queueActions: {
            now,
            onFinish: (item: QueueItem) => void finish(item),
            onMove: (item: QueueItem, days: number) => void move(item, days),
        },
    };
    return (
        <>
            {model.first ? (
                <>
                    <Heading ref={heading} over={`${greeting(now)}, ${firstName}`} title={model.first.title}>
                        {model.first.text}
                    </Heading>
                    {model.first.steps.length > 0 && <FirstSteps first={model.first} />}
                </>
            ) : direction === 'queue' ? (
                <>
                    <Heading ref={heading} over={longDay(now)} title={model.headline}>
                        {`${greeting(now)}, ${firstName}. ${model.start}`}
                    </Heading>
                    {above}
                    <QueueFirst {...parts} />
                </>
            ) : (
                <>
                    <Heading ref={heading} over={longDay(now)} title={`${greeting(now)}, ${firstName}`} quiet>
                        {model.late + model.pipeline.summary}
                    </Heading>
                    {above}
                    <Balanced {...parts} />
                </>
            )}
            {model.hub && (
                <div className="mt-12">
                    <HubPart hub={model.hub} onExport={onExport} />
                </div>
            )}
        </>
    );
}

function Heading({
    ref,
    over,
    title,
    quiet,
    children,
}: {
    ref: React.Ref<HTMLHeadingElement>;
    over: string;
    title: string;
    quiet?: boolean;
    children: string;
}) {
    return (
        <header className="mb-7 md:mb-9">
            <p className="text-sm text-foreground-muted">{over}</p>
            <h1 ref={ref} tabIndex={-1} className={quiet ? 'mt-1 outline-none' : 'mt-1 outline-none md:text-2xl'}>
                {title}
            </h1>
            <p className="mt-2 text-foreground-soft">{children}</p>
        </header>
    );
}

interface DirectionProps {
    model: HomeModel;
    queueActions: Pick<React.ComponentProps<typeof Queue>, 'now' | 'onFinish' | 'onMove'>;
}

/** 1) The queue takes the page. Everything else is a quiet column beside it. */
function QueueFirst({ model, queueActions }: DirectionProps) {
    return (
        <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <Part title="Needs you" hideTitle>
                <Queue queue={model.queue} {...queueActions} />
                <div className="mt-4">
                    <Notes notes={model.notes} />
                </div>
            </Part>
            <div className="grid content-start gap-x-12 gap-y-9 md:grid-cols-2 xl:grid-cols-1">
                <Part title={model.pipeline.title}>
                    <p className="mb-2 text-sm text-foreground-soft">{model.pipeline.summary}</p>
                    <StageList stages={model.pipeline.stages} />
                    <TextLink href={model.pipeline.link.href}>{model.pipeline.link.text}</TextLink>
                </Part>
                <Part title={model.recent.title}>
                    <Recent rows={model.recent.rows} />
                </Part>
            </div>
        </div>
    );
}

/** 2) The pipeline across the page, then work and relationships side by side with the same weight. */
function Balanced({ model, queueActions }: DirectionProps) {
    return (
        <div className="flex flex-col gap-10">
            <Part title={model.pipeline.title} link={model.pipeline.link}>
                <StageCloth stages={model.pipeline.stages} />
            </Part>
            <div className="grid gap-x-8 gap-y-10 xl:grid-cols-2">
                <Part title="Needs you">
                    <Queue queue={model.queue} compact {...queueActions} />
                    <div className="mt-4">
                        <Notes notes={model.notes} />
                    </div>
                </Part>
                <Part title={model.relationships.title} link={model.relationships.link}>
                    <Relationships rows={model.relationships.rows} />
                </Part>
            </div>
        </div>
    );
}
