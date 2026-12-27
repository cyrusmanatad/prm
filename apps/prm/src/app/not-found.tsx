import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { PageState } from '@weavdash/ui/page-state';

/** `inWorkspace`: the shell is around it. */
export function NotFound({ inWorkspace = false }: { inWorkspace?: boolean }) {
    const content = (
        <PageState
            kind="error"
            heading="h1"
            title="Page not found"
            actions={
                <Button asChild variant="secondary">
                    <Link to="/">Go to the start page</Link>
                </Button>
            }
        >
            <p>Check the address, or start again from the start page.</p>
        </PageState>
    );
    if (inWorkspace) return content;
    return (
        <main id="main" tabIndex={-1}>
            {content}
        </main>
    );
}
