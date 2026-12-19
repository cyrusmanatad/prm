import { Button } from '@weavdash/ui/button';
import type { ReactNode } from 'react';
import { AppLink } from '../app/app-link';

/** One honest page for everything that has an address and no design yet. Prototype only. */
export function NotDesigned({
    title,
    holds,
    back,
    children,
}: {
    title: string;
    holds: string;
    back: { text: string; href: string };
    children?: ReactNode;
}) {
    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-9 lg:px-8">
            <div className="flex max-w-xl flex-col items-start gap-3">
                <h1 tabIndex={-1} className="outline-none">
                    {title}
                </h1>
                <p className="text-foreground-soft">{holds}</p>
                <p className="mt-4 w-full border-t-4 border-dotted border-border-control pt-5 text-sm text-foreground-soft">
                    {children ??
                        'This screen is not designed yet. The address works, so that you can judge the navigation; the content follows in a later step of the prototype.'}
                </p>
                <Button asChild variant="secondary">
                    <AppLink href={back.href}>{back.text}</AppLink>
                </Button>
            </div>
        </div>
    );
}
