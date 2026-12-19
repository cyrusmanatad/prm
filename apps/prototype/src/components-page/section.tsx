import type { ReactNode } from 'react';

/** One part of the page: what it is on the left, the real thing on the right. */
export function Section({
    id,
    title,
    text,
    children,
}: {
    id: string;
    title: string;
    text: string;
    children: ReactNode;
}) {
    return (
        <section
            id={id}
            aria-labelledby={`${id}-title`}
            className="scroll-mt-20 border-t border-border py-10 lg:scroll-mt-0 lg:py-14"
        >
            <div className="mb-8 max-w-xl wrap-anywhere">
                <h2 id={`${id}-title`} className="text-xl">
                    {title}
                </h2>
                <p className="mt-2 text-foreground-soft">{text}</p>
            </div>
            {children}
        </section>
    );
}

/** A named group of examples inside a section. */
export function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
    return (
        <div className="grid gap-x-10 gap-y-4 border-t border-border-subtle py-6 first:border-t-0 first:pt-0 last:pb-0 md:grid-cols-[11rem_minmax(0,1fr)]">
            <div className="wrap-anywhere">
                <h3 className="font-sans text-sm">{title}</h3>
                {note && <p className="mt-1 text-sm text-foreground-muted">{note}</p>}
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

/** An example with the name of its state. */
export function Example({ name, children }: { name: string; children: ReactNode }) {
    return (
        <div className="flex min-w-0 flex-col items-start gap-2">
            {children}
            <span className="text-xs text-foreground-muted">{name}</span>
        </div>
    );
}
