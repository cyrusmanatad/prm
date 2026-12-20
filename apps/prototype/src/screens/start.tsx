import { Wordmark } from '@weavdash/ui/logo';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '../app/app-link';

const VIEWS = [
    {
        name: 'Partner',
        text: 'A creator who finds, pitches and keeps brand partners.',
        path: '/partner/home',
    },
    {
        name: 'Brand',
        text: 'A company that works with creators and decides on their claims.',
        path: '/brand/home',
    },
    {
        name: 'Professional',
        text: 'A freelancer with clients. Home takes in the Professional Hub.',
        path: '/professional/home',
    },
];

/** The way into the prototype: first the chosen version of each Home, then the ones to compare it with. */
export function Start() {
    return (
        <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-10 px-5 py-16">
            <Wordmark />
            <div className="flex flex-col gap-3">
                <h1 className="text-2xl wrap-anywhere">Try the new WeavDash</h1>
                <p className="max-w-xl text-foreground-soft">
                    A prototype of the new interface, with invented people, brands and amounts. It is not connected to
                    your workspace. “Queue first” with a sidebar is the chosen version; the others are there to compare.
                    The dark bar at the top of each page changes the role, the data and the version.
                </p>
            </div>
            <ul className="rounded-lg border border-border bg-surface">
                {VIEWS.map(({ name, text, path }) => (
                    <li
                        key={path}
                        className="grid gap-x-6 gap-y-3 border-t border-border-subtle px-5 py-5 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6"
                    >
                        <div>
                            <h2>{name}</h2>
                            <p className="text-sm text-foreground-soft">{text}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {[
                                { label: 'Queue first', href: path },
                                { label: 'Balanced', href: `${path}?home=balanced` },
                                { label: 'With rail', href: `${path}?nav=rail` },
                            ].map(({ label, href }) => (
                                <AppLink
                                    key={label}
                                    href={href}
                                    aria-label={`${name}: ${label}`}
                                    className="flex min-h-control items-center gap-2 rounded-md border border-border-control px-4 text-sm font-semibold transition-colors hover:border-primary hover:text-primary"
                                >
                                    {label}
                                    <ArrowRight aria-hidden="true" className="size-4" />
                                </AppLink>
                            ))}
                        </div>
                    </li>
                ))}
            </ul>
            <p>
                <AppLink
                    href="/components"
                    className="inline-flex min-h-control items-center rounded-sm text-sm font-semibold text-primary underline underline-offset-4"
                >
                    See colours, type and controls
                </AppLink>
            </p>
        </main>
    );
}
