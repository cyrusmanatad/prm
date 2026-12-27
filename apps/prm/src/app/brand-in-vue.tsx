import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import { useState } from 'react';
import { ApiError } from '../lib/errors/api-error';
import { useServices } from '../lib/session/context';
import type { OpenWorkspace } from '../lib/session/session';

/** Until the first Brand screen exists here. The Vue pages open the workspace of their own session, so it is set first. */
export function BrandInVue({ workspace }: { workspace: OpenWorkspace }) {
    const { session } = useServices();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function open() {
        setPending(true);
        setError(null);
        try {
            await session.selectForVue(workspace.scope);
            window.location.assign('/brand/home');
        } catch (failure) {
            setPending(false);
            setError(failure instanceof ApiError ? failure.message : 'Something went wrong. Please try again.');
        }
    }
    return (
        <PageState
            kind="empty"
            heading="h1"
            title="Brand pages are not here yet"
            actions={
                <Button pending={pending} onClick={() => void open()}>
                    Open the current WeavDash
                </Button>
            }
        >
            <p>You can work with {workspace.name} in the current WeavDash.</p>
            {error && <Notice kind="error" title={error} className="mt-4" />}
        </PageState>
    );
}
