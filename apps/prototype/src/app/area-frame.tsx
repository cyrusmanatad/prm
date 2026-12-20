import { useNavigate } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import type { ReactNode } from 'react';
import { ReadOnlyNote } from '../screens/shared/read-only-note';
import { AppLink } from './app-link';
import { readOnlyReasons } from './read-only';
import { afterDraw } from './save';
import { usePlace } from './use-place';
import { parseSearch } from './view';

/** The page of an area of a creator, with the reason at the top if nothing can be changed. */
export function AreaFrame({ wide, children }: { wide?: boolean; children: ReactNode }) {
    const { experience, ended, roleWrites } = usePlace();
    return (
        <div className={`mx-auto px-4 py-6 sm:px-6 md:py-8 lg:px-8 ${wide ? 'max-w-[96rem]' : 'max-w-6xl'}`}>
            {readOnlyReasons({ experience, ended, roleWrites }).map((reason) => (
                <ReadOnlyNote key={reason.title} {...reason} />
            ))}
            {children}
        </div>
    );
}

/** Asks for the page again. The button goes away with the error, so the focus moves to the heading. */
export function useRetry() {
    const { search } = usePlace();
    const navigate = useNavigate();
    return () => {
        void navigate({
            to: '.',
            search: (now: object) => ({ ...now, ...parseSearch({ ...search, state: 'normal' }), state: undefined }),
            replace: true,
        });
        afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus());
    };
}

/** What stands in place of content that is loading, failed or not there. `one` names it: "request". */
export function AreaState({
    heading,
    many,
    missing,
    children,
}: {
    /** The title while there is no content, such as "Onboarding". */
    heading: string;
    /** What is loading: "requests". */
    many: string;
    /** For a record that does not exist: what it is and the way back. */
    missing?: { title: string; text?: string; back: { text: string; href: string } } | false;
    children: ReactNode;
}) {
    const { view } = usePlace();
    const retry = useRetry();
    if (view.state === 'loading') {
        return (
            <>
                <h1 tabIndex={-1} className="mb-5 outline-none">
                    {heading}
                </h1>
                <div className="rounded-lg border border-border bg-surface">
                    <LoadingRows label={`Loading ${many}`} rows={6} />
                </div>
            </>
        );
    }
    if (view.state === 'error') {
        return (
            <>
                <h1 tabIndex={-1} className="mb-5 outline-none">
                    {heading}
                </h1>
                <div className="rounded-lg border border-border bg-surface">
                    <PageState
                        kind="error"
                        title={`The ${many} did not load`}
                        actions={<Button onClick={retry}>Try again</Button>}
                    >
                        WeavDash did not answer. Nothing is lost.
                    </PageState>
                </div>
            </>
        );
    }
    if (missing) {
        return (
            <PageState
                kind="empty"
                heading="h1"
                title={missing.title}
                actions={
                    <Button asChild variant="secondary">
                        <AppLink back href={missing.back.href}>
                            {missing.back.text}
                        </AppLink>
                    </Button>
                }
            >
                {missing.text ?? 'It may have been removed, or the address belongs to another workspace.'}
            </PageState>
        );
    }
    return children;
}
