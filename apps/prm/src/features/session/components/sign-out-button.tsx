import { Button } from '@weavdash/ui/button';
import { useSignOut } from '../../../lib/session/sign-out';
import { FailureNotice } from './failure-notice';

/** For pages outside a workspace, where nothing can be unsaved. */
export function SignOutButton() {
    const { pending, error, signOut } = useSignOut();
    return (
        <>
            <Button variant="ghost" pending={pending} onClick={() => void signOut()}>
                Sign out
            </Button>
            {Boolean(error) && (
                <div className="basis-full">
                    <FailureNotice title="You are still signed in" error={error} />
                </div>
            )}
        </>
    );
}
