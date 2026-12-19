import { cn } from '@weavdash/ui/cn';
import { Dialog, DialogContent, DialogTitle } from '@weavdash/ui/dialog';
import { Input } from '@weavdash/ui/input';
import type { LucideIcon } from 'lucide-react';
import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface Command {
    id: string;
    label: string;
    href: string;
    icon?: LucideIcon;
    note?: string;
}
export interface CommandGroup {
    label: string;
    commands: Command[];
}

/** Every word of the query must be somewhere in the name or the note. */
export function filterCommands(groups: CommandGroup[], query: string): CommandGroup[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return groups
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
 * Goes to a page or starts something new. The focus stays in the field, which names the active option
 * (combobox with a list box). It finds no records, because no endpoint searches across them.
 */
export function CommandMenu({
    open,
    onOpenChange,
    groups,
    onRun,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    groups: CommandGroup[];
    onRun: (href: string) => void;
}) {
    const opener = useRef<HTMLElement | null>(null);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                aria-describedby={undefined}
                className="mt-4 mb-auto max-w-xl gap-0 overflow-hidden p-0 sm:mt-[12dvh]"
                onOpenAutoFocus={() => {
                    opener.current = document.activeElement as HTMLElement | null;
                }}
                onCloseAutoFocus={(event) => {
                    // Radix returns the focus only to a trigger, and this dialog also opens from the keyboard.
                    event.preventDefault();
                    opener.current?.focus();
                    opener.current = null;
                }}
            >
                <DialogTitle className="sr-only">Go to a page or start something new</DialogTitle>
                <CommandList
                    groups={groups}
                    onRun={(href) => {
                        opener.current = null;
                        onOpenChange(false);
                        onRun(href);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function CommandList({ groups, onRun }: { groups: CommandGroup[]; onRun: (href: string) => void }) {
    const id = useId();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const list = useRef<HTMLDivElement>(null);
    const found = filterCommands(groups, query);
    const commands = found.flatMap((group) => group.commands);
    const optionId = (command: Command) => `${id}-${command.id}`;
    const current = commands[active];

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
            onRun(current.href);
        }
    }

    return (
        <>
            <div className="relative border-b border-border py-3 pr-16 pl-3">
                <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-foreground-muted"
                />
                <Input
                    role="combobox"
                    aria-label="Go to or create"
                    aria-expanded="true"
                    aria-controls={`${id}-list`}
                    aria-activedescendant={current && optionId(current)}
                    aria-autocomplete="list"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Go to or create"
                    className="pl-10"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setActive(0);
                    }}
                    onKeyDown={onKeyDown}
                />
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
                            const { icon: Icon, label, note, href } = command;
                            const selected = command === current;
                            return (
                                // The field handles the keyboard for every option.
                                <div
                                    key={command.id}
                                    id={optionId(command)}
                                    role="option"
                                    aria-selected={selected}
                                    onPointerMove={() => setActive(commands.indexOf(command))}
                                    onClick={() => onRun(href)}
                                    className={cn(
                                        'flex min-h-control cursor-pointer items-center gap-3 rounded-sm px-3 text-sm font-medium',
                                        selected && 'bg-primary-wash text-primary',
                                    )}
                                >
                                    {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
                                    <span className="truncate">{label}</span>
                                    {note && <span className="text-xs text-foreground-muted">{note}</span>}
                                    {selected && (
                                        <CornerDownLeft aria-hidden="true" className="ml-auto size-3.5 shrink-0" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
            <p role="status" className={cn('text-sm text-foreground-soft', !commands.length && 'p-6')}>
                {!commands.length &&
                    `No page or action matches “${query}”. This menu does not search leads or contacts.`}
            </p>
        </>
    );
}
