import { cn } from '@weavdash/ui/cn';
import { Dialog, DialogContent, DialogTitle } from '@weavdash/ui/dialog';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useLeavingLayer } from './use-leaving-layer';

export interface Command {
    id: string;
    label: string;
    icon?: LucideIcon | undefined;
    note?: string | undefined;
    run: () => void;
    /** It opens another layer over the page. */
    opensLayer?: boolean;
}
export interface CommandGroup {
    label: string;
    commands: Command[];
    /** Shown only before anything is typed, as the pages visited lately. */
    whileEmpty?: boolean;
}

/** Every word of the query must be somewhere in the name or the note. */
export function filterCommands(groups: CommandGroup[], query: string): CommandGroup[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return groups
        .filter(({ whileEmpty }) => !whileEmpty || !words.length)
        .map((group) => ({
            ...group,
            commands: group.commands.filter(({ label, note = '' }) => {
                const text = `${group.label} ${label} ${note}`.toLowerCase();
                return words.every((word) => text.includes(word));
            }),
        }))
        .filter(({ commands }) => commands.length);
}

/**
 * Goes to a page or starts something new. The focus stays in the field, which names the active option (combobox with a
 * list box). It does not search records.
 */
export function CommandMenu({
    open,
    onOpenChange,
    groups,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    groups: CommandGroup[];
}) {
    const { onLeave, openNext, onCloseAutoFocus } = useLeavingLayer();
    // Each opening starts anew, also one that comes while the last one still fades out.
    const [opening, setOpening] = useState({ open, count: 0 });
    if (opening.open !== open) setOpening({ open, count: opening.count + (open ? 1 : 0) });
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                aria-describedby={undefined}
                className="mt-4 mb-auto max-w-xl gap-0 overflow-hidden p-0 sm:mt-[12dvh]"
                closeButton={false}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <DialogTitle className="sr-only">Go to a page or start something new</DialogTitle>
                <CommandList
                    key={opening.count}
                    groups={groups}
                    onRun={(command) => {
                        onLeave();
                        onOpenChange(false);
                        if (command.opensLayer) openNext(command.run);
                        else command.run();
                    }}
                    onClose={() => onOpenChange(false)}
                />
            </DialogContent>
        </Dialog>
    );
}

function CommandList({
    groups,
    onRun,
    onClose,
}: {
    groups: CommandGroup[];
    onRun: (command: Command) => void;
    onClose: () => void;
}) {
    const id = useId();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const field = useRef<HTMLInputElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const found = filterCommands(groups, query);
    const commands = found.flatMap((group) => group.commands);
    const optionId = (command: Command) => `${id}-${command.id}`;
    const current = commands[active];

    useEffect(() => field.current?.focus(), []);
    useEffect(() => {
        list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    function onKeyDown(event: KeyboardEvent) {
        const last = commands.length - 1;
        const next = {
            ArrowDown: active === last ? 0 : active + 1,
            ArrowUp: active <= 0 ? last : active - 1,
        }[event.key];
        if (next !== undefined && commands.length) {
            event.preventDefault();
            setActive(next);
        } else if (event.key === 'Enter' && current && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onRun(current);
        }
    }

    return (
        <>
            <div className="flex items-center gap-3 border-b border-border pr-3 pl-5">
                <Search aria-hidden="true" className="size-4.5 shrink-0 text-foreground-muted" />
                <input
                    ref={field}
                    role="combobox"
                    aria-label="Go to or create"
                    aria-expanded="true"
                    aria-controls={`${id}-list`}
                    aria-activedescendant={current && optionId(current)}
                    aria-autocomplete="list"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Go to or create"
                    // The whole dialog is the field: the caret shows where the focus is.
                    className="h-14 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-foreground-muted"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setActive(0);
                    }}
                    onKeyDown={onKeyDown}
                />
                <button
                    type="button"
                    // The name holds what the key shows, for those who speak to their computer.
                    aria-label="Esc: close"
                    onClick={onClose}
                    className="grid min-h-control min-w-control place-items-center rounded-md hover:bg-primary-wash"
                >
                    <kbd className="hidden rounded-sm border border-border-control px-1.5 py-0.5 font-sans text-xs font-medium text-foreground-soft sm:inline">
                        Esc
                    </kbd>
                    {/* A phone has no Escape key. */}
                    <X aria-hidden="true" className="size-4.5 text-foreground-soft sm:hidden" />
                </button>
            </div>
            <div
                ref={list}
                id={`${id}-list`}
                role="listbox"
                aria-label="Pages and actions"
                className="max-h-[min(26rem,60dvh)] overflow-y-auto overscroll-contain p-2 empty:hidden"
            >
                {found.map((group, index) => (
                    <div key={group.label} role="group" aria-labelledby={`${id}-group-${index}`}>
                        <p
                            id={`${id}-group-${index}`}
                            role="presentation"
                            className="px-3 pt-3 pb-1 text-xs font-semibold text-foreground-muted"
                        >
                            {group.label}
                        </p>
                        {group.commands.map((command) => {
                            const { icon: Icon, label, note } = command;
                            const selected = command === current;
                            return (
                                // The field handles the keyboard for every option.
                                <div
                                    key={command.id}
                                    id={optionId(command)}
                                    role="option"
                                    aria-selected={selected}
                                    onPointerMove={() => setActive(commands.indexOf(command))}
                                    onClick={() => onRun(command)}
                                    className={cn(
                                        'flex min-h-control cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium',
                                        selected && 'bg-primary-wash',
                                    )}
                                >
                                    {Icon && (
                                        <Icon aria-hidden="true" className="size-4 shrink-0 text-foreground-soft" />
                                    )}
                                    <span className="min-w-0 wrap-anywhere">
                                        {label}
                                        {note && (
                                            <span className="font-normal text-foreground-muted">
                                                <span aria-hidden="true"> — </span>
                                                {note}
                                            </span>
                                        )}
                                    </span>
                                    {selected && <ArrowRight aria-hidden="true" className="ml-auto size-4 shrink-0" />}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
            <p role="status" className={cn('text-sm text-foreground-soft', !commands.length && 'p-6')}>
                {!commands.length && `No page or action matches “${query}”. This menu does not search your records.`}
            </p>
            <p
                aria-hidden="true"
                className="hidden items-center gap-4 border-t border-border px-5 py-2.5 text-xs text-foreground-muted sm:flex"
            >
                <span>
                    <Key>↑</Key> <Key>↓</Key> to move
                </span>
                <span>
                    <Key>Enter</Key> to open
                </span>
            </p>
        </>
    );
}

const Key = ({ children }: { children: string }) => (
    <kbd className="rounded-sm border border-border-control px-1 font-sans font-medium text-foreground-soft">
        {children}
    </kbd>
);
