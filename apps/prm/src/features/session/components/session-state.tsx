import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { useServices } from '../../../lib/session/context';
import { failureOf } from '../lib/failure';

export function SessionLoading({ label = 'Opening WeavDash' }: { label?: string }) {
    return (
        <main id="main" tabIndex={-1} className="mx-auto max-w-3xl py-10">
            <LoadingRows label={label} />
        </main>
    );
}

/** The session could not be loaded, so it is not known who is signed in. */
export function SessionFailed({ error, workspaceId }: { error: unknown; workspaceId?: string }) {
    const { session } = useServices();
    const { title, text } = failureOf(error);
    return (
        <main id="main" tabIndex={-1} className="mx-auto max-w-3xl">
            <PageState
                kind="error"
                heading="h1"
                title="WeavDash could not be opened"
                actions={<Button onClick={() => void session.start(workspaceId)}>Try again</Button>}
            >
                <p>{title}</p>
                {text && <p>{text}</p>}
            </PageState>
        </main>
    );
}
