import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import type { ReactNode } from 'react';
import { ApiError } from '../../../lib/errors/api-error';
import { useWorkspace } from '../../../lib/session/context';
import { lastList } from '../lib/last-list';
import { wordsFor, type Words } from '../lib/words';

/** To the list as it was left, with its view and filters. */
export function ToList({ children, className }: { children: ReactNode; className?: string }) {
    const { id, scope } = useWorkspace();
    return (
        <Link to="/w/$workspaceId/leads" params={{ workspaceId: id }} search={lastList(scope)} className={className}>
            {children}
        </Link>
    );
}

export function BackToList() {
    const words = wordsFor(useWorkspace());
    return (
        <ToList className="mb-1 inline-flex min-h-control items-center rounded-sm text-sm font-semibold text-foreground-soft hover:text-primary">
            <span aria-hidden="true" className="mr-1.5">
                ←
            </span>
            {words.Many}
        </ToList>
    );
}

/** Deleted, of another workspace, never there, or no ID at all: the page does not say which. */
export function NotFound() {
    const words = wordsFor(useWorkspace());
    return (
        <PageState
            kind="error"
            heading="h1"
            title={`We could not find this ${words.one}`}
            actions={
                <Button asChild variant="secondary">
                    <ToList>All {words.many}</ToList>
                </Button>
            }
        >
            <p>Check the address. It may also have been deleted.</p>
        </PageState>
    );
}

/** Instead of a page whose data is not there. */
export function Waiting({
    query,
    label,
    title,
}: {
    query: { error: unknown; isPaused: boolean; refetch: () => unknown };
    /** While it loads. */
    label: string;
    /** When it failed. */
    title: string;
}) {
    const { error, isPaused, refetch } = query;
    if (!error && !isPaused) return <LoadingRows label={label} />;
    return (
        <PageState
            kind="error"
            heading="h1"
            title={title}
            actions={
                !isPaused && (
                    <Button
                        onClick={() => {
                            // The button goes away with this state.
                            document.getElementById('main')?.focus();
                            void refetch();
                        }}
                    >
                        Try again
                    </Button>
                )
            }
        >
            <p>
                {isPaused
                    ? 'You are offline. It is loaded as soon as you are connected again.'
                    : error instanceof ApiError
                      ? error.message
                      : 'Something went wrong. Please try again.'}
            </p>
            {error instanceof ApiError && <p className="mt-1.5 text-foreground-muted">Reference: {error.requestId}</p>}
        </PageState>
    );
}

export function ReadOnlyNote({ words }: { words: Words }) {
    return (
        <div role="note">
            <Notice kind="read-only" title={`You can look at ${words.many}, but not change them`}>
                <p>An owner or admin of the workspace can give you another role.</p>
            </Notice>
        </div>
    );
}
