import { cn } from '@weavdash/ui/cn';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { AppLink } from '../app/app-link';
import { CHOICES, EXPERIENCES, viewOf, type Experience, type ViewKey, type ViewSearch } from '../app/view';

const LABELS: Record<ViewKey, { title: string; names: Record<string, string> }> = {
    role: {
        title: 'Role',
        names: { owner: 'Owner', admin: 'Admin', manager: 'Manager', member: 'Member', viewer: 'Viewer' },
    },
    home: { title: 'Home', names: { queue: '1 Queue first', balanced: '2 Balanced' } },
    record: { title: 'Partner record', names: { tabs: '1 Tabs', page: '2 One page' } },
    nav: { title: 'Navigation', names: { sidebar: 'A Sidebar', rail: 'B Rail' } },
    data: { title: 'Data', names: { normal: 'Normal', empty: 'Empty', busy: 'Busy' } },
    state: { title: 'Page', names: { normal: 'Normal', loading: 'Loading', error: 'Error', paused: 'Access ended' } },
    save: { title: 'Next save', names: { works: 'Works', fails: 'Fails', conflict: 'Someone was first' } },
    plan: { title: 'Plan', names: { room: 'Has room', full: 'Is full' } },
    form: { title: 'Client form', names: { page: '1 One page', steps: '2 Steps' } },
    accent: { title: 'Accent', names: { purple: 'Purple', burgundy: 'Burgundy' } },
};
const ORDER: ViewKey[] = ['role', 'nav', 'home', 'record', 'data', 'state', 'save', 'plan', 'form', 'accent'];
/**
 * Only a Professional has a plan, and it shares only leads, so its Brands have no parts. The client form is a choice
 * on the page of the client.
 */
const offered = (key: ViewKey, experience: Experience) =>
    key !== 'form' &&
    (key === 'record' ? experience !== 'professional' : key !== 'plan' || experience === 'professional');
const EXPERIENCE_NAMES = { partner: 'Partner', brand: 'Brand', professional: 'Professional' };

/**
 * The controls of the prototype, not of the product: dark, above the shell, and folded. On a phone it scrolls away
 * with the page and opens in its flow, so it never lies over content.
 */
export function PrototypePanel({
    experience,
    search,
    onExperience,
    onChange,
    outside,
}: {
    experience: Experience;
    search: ViewSearch;
    /** For a page that someone outside the workspace sees: what it is, its choices, and the way back. */
    outside?: { name: string; keys: ViewKey[]; back: { /** Follows "Back". */ text: string; href: string } };
    onExperience: (experience: Experience) => void;
    onChange: (change: ViewSearch) => void;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const toggle = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLElement>(null);
    const view = viewOf(search);

    useEffect(() => {
        if (!open) return;
        function onPointerDown(event: PointerEvent) {
            if (!panel.current?.contains(event.target as Node)) setOpen(false);
        }
        document.addEventListener('pointerdown', onPointerDown);
        return () => document.removeEventListener('pointerdown', onPointerDown);
    }, [open]);

    return (
        <aside
            ref={panel}
            aria-label="Prototype controls"
            className="order-first bg-foreground text-sm text-background md:sticky md:top-0 md:z-40 [&_:focus-visible]:outline-progress"
            onKeyDown={(event) => {
                if (event.key !== 'Escape' || !open) return;
                setOpen(false);
                toggle.current?.focus();
            }}
        >
            {/* With very large text its parts stand below each other. From `md` on the shell counts on one line. */}
            <div className="flex min-h-11 flex-wrap items-center gap-x-3 px-4 md:h-10 md:flex-nowrap">
                <p className="min-w-0 flex-1 basis-20 truncate">
                    <strong className="font-semibold">Prototype</strong>
                    <span className="hidden sm:inline">
                        {' '}
                        with invented data.{' '}
                        {outside
                            ? `${outside.name}.`
                            : `${EXPERIENCE_NAMES[experience]}, ${LABELS.role.names[view.role]?.toLowerCase()}, ${LABELS.nav.names[view.nav]}, ${LABELS.home.names[view.home]}.`}
                    </span>
                </p>
                {outside && (
                    <AppLink
                        href={outside.back.href}
                        className="flex min-h-control shrink-0 items-center rounded-sm px-2 font-semibold whitespace-pre underline underline-offset-4"
                    >
                        Back<span className="max-sm:sr-only"> {outside.back.text}</span>
                    </AppLink>
                )}
                <button
                    ref={toggle}
                    type="button"
                    aria-expanded={open}
                    aria-controls={id}
                    onClick={() => setOpen(!open)}
                    className="flex min-h-control shrink-0 items-center gap-1.5 rounded-sm px-2 font-semibold underline-offset-4 hover:underline"
                >
                    Change view
                    <ChevronDown
                        aria-hidden="true"
                        className={cn('size-4 transition-transform', open && 'rotate-180')}
                    />
                </button>
            </div>
            <div
                id={id}
                hidden={!open}
                className="bg-foreground px-4 pt-1 pb-4 md:absolute md:top-full md:right-0 md:w-104 md:rounded-bl-lg md:shadow-float"
            >
                <div className="flex flex-col gap-3">
                    {!outside && (
                        <Choice
                            title="Experience"
                            value={experience}
                            options={EXPERIENCES.map((value) => ({ value, name: EXPERIENCE_NAMES[value] }))}
                            onChange={(value) => onExperience(value as Experience)}
                        />
                    )}
                    {ORDER.filter((key) => (outside ? outside.keys.includes(key) : offered(key, experience))).map(
                        (key) => (
                            <Choice
                                key={key}
                                title={LABELS[key].title}
                                value={view[key]}
                                options={CHOICES[key].map((value) => ({
                                    value,
                                    name: LABELS[key].names[value] ?? value,
                                }))}
                                onChange={(value) => onChange({ [key]: value })}
                            />
                        ),
                    )}
                </div>
                <p className="mt-4 text-xs text-background/80">
                    The address keeps this view, so you can share it. The clock stands at Thursday 17 December 2026,
                    09:20.
                </p>
                <p className="mt-2 flex gap-5 font-semibold">
                    <AppLink href="/" className="flex min-h-control items-center underline underline-offset-4">
                        Start page
                    </AppLink>
                    <AppLink
                        href="/components"
                        className="flex min-h-control items-center underline underline-offset-4"
                    >
                        Controls and colours
                    </AppLink>
                </p>
            </div>
        </aside>
    );
}

function Choice({
    title,
    value,
    options,
    onChange,
}: {
    title: string;
    value: string;
    options: { value: string; name: string }[];
    onChange: (value: string) => void;
}) {
    const name = useId();
    return (
        <fieldset className="md:grid md:grid-cols-[5.5rem_minmax(0,1fr)] md:items-center">
            <legend className="mb-1 text-xs font-semibold text-background/80 md:float-left md:mb-0">{title}</legend>
            <div className="flex flex-wrap gap-1">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="flex min-h-control cursor-pointer items-center rounded-sm border border-background/25 px-2.5 font-medium has-checked:border-transparent has-checked:bg-background has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-progress md:min-h-7 md:px-2"
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                            className="sr-only"
                        />
                        {option.name}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
