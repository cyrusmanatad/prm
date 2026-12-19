import { Button } from '@weavdash/ui/button';
import { X } from 'lucide-react';
import { useRef, useState, type FocusEvent } from 'react';
import { flushSync } from 'react-dom';
import { greeting, longDay } from './format';
import type { HomeModel, QueueItem } from './model';
import { HubPart, LimitNote, Notes, Part, Recent, Relationships, StageCloth, StageList } from './parts';
import { focusRow, Queue, TextLink } from './queue';
import { FailedHome, FirstSteps, LoadingHome, ReadOnlyNote } from './states';

export interface HomeProps {
    direction: 'queue' | 'balanced';
    status: 'ready' | 'loading' | 'error';
    /** Why nothing can be changed, if so: one for each reason. */
    readOnly: { title: string; text: string }[];
    firstName: string;
    now: Date;
    /** Builds Home without the items that were finished or moved on this page. */
    build: (removed: ReadonlySet<string>) => HomeModel;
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

function ReadyHome({ direction, firstName, now, build }: Omit<HomeProps, 'status' | 'readOnly' | 'onRetry'>) {
    const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
    const [notice, setNotice] = useState<{ text: string; undo?: { item: string; removed: ReadonlySet<string> } }>();
    const heading = useRef<HTMLHeadingElement>(null);
    /** What had the focus before the message took it. */
    const before = useRef<HTMLElement>(null);
    const model = build(removed);

    /** Takes the row away and puts the focus on the row that follows, or on the heading after the last one. */
    function remove({ id }: QueueItem, text: string) {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-queue-item]')];
        const next = rows[rows.findIndex((row) => row.dataset.queueItem === id) + 1]?.dataset.queueItem;
        flushSync(() => {
            setRemoved(new Set([...removed, id]));
            setNotice({ text, undo: { item: id, removed } });
        });
        if (!focusRow(next)) heading.current?.focus();
    }

    function undo(last: { item: string; removed: ReadonlySet<string> }) {
        flushSync(() => {
            setRemoved(last.removed);
            setNotice(undefined);
        });
        if (!focusRow(last.item)) heading.current?.focus();
    }

    /** The page stays where it is. */
    function dismiss() {
        flushSync(() => setNotice(undefined));
        const target = before.current?.isConnected ? before.current : heading.current;
        target?.focus({ preventScroll: true });
    }

    const message = (
        // Before the queue, so that Undo is near the row for the keyboard. It floats, because the row can be far down.
        <div
            role="status"
            onFocus={({ currentTarget, relatedTarget }: FocusEvent<HTMLDivElement>) => {
                if (!currentTarget.contains(relatedTarget)) before.current = relatedTarget as HTMLElement | null;
            }}
            className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto w-fit max-w-md md:bottom-6"
        >
            {notice && (
                <div className="flex animate-rise-in items-center gap-2 rounded-md border border-border bg-surface py-1.5 pr-1.5 pl-4 text-sm shadow-float">
                    <p className="mr-2 font-medium">{notice.text}</p>
                    {notice.undo && (
                        <Button variant="ghost" onClick={() => notice.undo && undo(notice.undo)}>
                            Undo
                        </Button>
                    )}
                    <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={dismiss}>
                        <X aria-hidden="true" />
                    </Button>
                </div>
            )}
        </div>
    );
    const above = (
        <>
            {message}
            {model.limit && <LimitNote limit={model.limit} />}
        </>
    );

    const parts = { model, queueActions: { now, onRemove: remove } };
    return (
        <>
            {model.first ? (
                <>
                    <Heading ref={heading} over={`${greeting(now)}, ${firstName}`} title={model.first.title}>
                        {model.first.text}
                    </Heading>
                    {message}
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
                    <HubPart
                        hub={model.hub}
                        onExport={(name) => setNotice({ text: `${name}: the prototype does not create files.` })}
                    />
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
    queueActions: Pick<React.ComponentProps<typeof Queue>, 'now' | 'onRemove'>;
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
