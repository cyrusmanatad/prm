import { Wordmark } from '@weavdash/ui/logo';
import type { ReactNode } from 'react';

/** A page outside a workspace: one short column with the name of the product. */
export function EntryFrame({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
    return (
        <main id="main" tabIndex={-1} className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 px-5 py-10 sm:py-20">
            <Wordmark />
            <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                    <h1 tabIndex={-1}>{title}</h1>
                    {intro && <div className="text-foreground-soft">{intro}</div>}
                </div>
                {children}
            </div>
        </main>
    );
}
