import { Button } from '@weavdash/ui/button';
import { useSignOut } from '../../../lib/session/sign-out';
import { FailureNotice } from './failure-notice';

/** A sign-out from inside a workspace that failed. It is told above whatever the start page shows then. */
export interface FailedSignOut {
    error: unknown;
    clear: () => void;
}

export const StillSignedIn = ({ error }: { error: unknown }) =>
    Boolean(error) && <FailureNotice title="You are still signed in" error={error} />;

/** For pages outside a workspace, where nothing can be unsaved. */
export function SignOutButton({ onTry }: { onTry?: () => void }) {
    const { pending, error, signOut } = useSignOut();
    return (
        <>
            <Button
                variant="ghost"
                pending={pending}
                onClick={() => {
                    onTry?.();
                    void signOut();
                }}
            >
                Sign out
            </Button>
            {Boolean(error) && (
                <div className="basis-full">
                    <StillSignedIn error={error} />
                </div>
            )}
        </>
    );
}
