import { getRouteApi, Link } from '@tanstack/react-router';
import { cn } from '@weavdash/ui/cn';
import { Wordmark } from '@weavdash/ui/logo';
import { useLayoutEffect } from 'react';
import { Cloth } from './cloth';
import { Colours } from './colours';
import { Confirmations } from './confirmations';
import { Buttons, States } from './controls';
import { Choices, Fields, WholeForm } from './forms';
import { Layers } from './layers';
import { PageStates } from './page-states';
import { Tables } from './tables';
import { Together } from './together';
import { LogoSection, Type } from './type';

const route = getRouteApi('/components');

const PARTS = [
    { id: 'together', title: 'Together' },
    { id: 'colour', title: 'Colour' },
    { id: 'type', title: 'Type' },
    { id: 'logo', title: 'Logo' },
    { id: 'buttons', title: 'Buttons' },
    { id: 'fields', title: 'Text fields' },
    { id: 'choices', title: 'Choices and tabs' },
    { id: 'form', title: 'A whole form' },
    { id: 'stages', title: 'Stages and badges' },
    { id: 'tables', title: 'Tables' },
    { id: 'layers', title: 'Menus, dialogs and sheets' },
    { id: 'confirmation', title: 'Confirmation' },
    { id: 'states', title: 'Page states' },
];

/** Every token and control of `@weavdash/ui`, in every state and both accents. */
export function ComponentsPage() {
    const { accent = 'purple' } = route.useSearch();

    // On the root element, because menus and dialogs are placed outside this page.
    useLayoutEffect(() => {
        document.documentElement.dataset.appearance = accent;
        return () => {
            delete document.documentElement.dataset.appearance;
        };
    }, [accent]);

    return (
        <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
            <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-background px-5 py-2 lg:h-dvh lg:flex-col lg:flex-nowrap lg:overflow-y-auto lg:items-stretch lg:justify-start lg:gap-10 lg:border-r lg:border-b-0 lg:px-6 lg:py-8">
                <Link to="/" aria-label="WeavDash prototype, start page" className="rounded-sm">
                    <Wordmark />
                </Link>
                <nav aria-label="On this page" className="hidden lg:block">
                    <ul className="border-l-2 border-border">
                        {PARTS.map(({ id, title }) => (
                            <li key={id}>
                                <a
                                    href={`#${id}`}
                                    className="-ml-0.5 flex min-h-control items-center border-l-2 border-transparent pl-4 text-sm font-medium text-foreground-soft transition-colors hover:border-primary hover:text-primary"
                                >
                                    {title}
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>
                <AccentSwitch accent={accent} />
            </header>
            <main className="min-w-0">
                <div className="mx-auto max-w-5xl px-5 sm:px-8 lg:px-12">
                    <div className="py-10 lg:py-16">
                        <h1 className="max-w-2xl text-2xl">Colours, type and controls</h1>
                        <p className="mt-4 max-w-xl text-foreground-soft">
                            The parts the new WeavDash interface is made of. Nothing here is a picture: each control is
                            the one the product will use, so press it, tab to it and change the accent.
                        </p>
                        <Cloth className="mt-10 h-32 w-full rounded-lg lg:h-42" />
                    </div>
                    <Together />
                    <Colours />
                    <Type />
                    <LogoSection />
                    <Buttons />
                    <Fields />
                    <Choices />
                    <WholeForm />
                    <States />
                    <Tables />
                    <Layers />
                    <Confirmations />
                    <PageStates />
                </div>
            </main>
        </div>
    );
}

function AccentSwitch({ accent }: { accent: string }) {
    const navigate = route.useNavigate();
    return (
        <div
            role="group"
            aria-label="Accent"
            className="flex gap-1 rounded-md border border-border bg-surface p-1 lg:mt-auto"
        >
            {(['purple', 'burgundy'] as const).map((value) => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={accent === value}
                    onClick={() =>
                        void navigate({
                            search: value === 'purple' ? {} : { accent: value },
                            replace: true,
                            resetScroll: false,
                        })
                    }
                    className={cn(
                        'flex min-h-control flex-1 items-center justify-center gap-2 rounded-sm px-2.5 text-sm font-semibold text-foreground-soft capitalize transition-colors hover:text-primary',
                        'aria-pressed:bg-primary-soft aria-pressed:text-primary',
                    )}
                >
                    <span data-appearance={value} className="hidden size-3 rounded-full bg-primary sm:block" />
                    {value}
                </button>
            ))}
        </div>
    );
}
