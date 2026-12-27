import { Button } from '@weavdash/ui/button';
import type { VueStep as Step } from '../lib/steps';
import { EntryFrame } from './entry-frame';
import { SignOutButton, StillSignedIn, type FailedSignOut } from './sign-out-button';

/** A step that only the Vue application has. The link is an ordinary one: another application answers it. */
export function VueStep({ step, onSkip, signOut }: { step: Step; onSkip: () => void; signOut: FailedSignOut }) {
    return (
        <EntryFrame
            title={step.title}
            intro={
                <>
                    <p>{step.text}</p>
                    <p className="mt-2">This step is not part of the new WeavDash yet. It opens in the current one.</p>
                </>
            }
        >
            <StillSignedIn error={signOut.error} />
            <div className="flex flex-wrap gap-2">
                <Button asChild>
                    <a href={step.href}>{step.action}</a>
                </Button>
                {step.optional && (
                    <Button variant="secondary" onClick={onSkip}>
                        Not now
                    </Button>
                )}
                <SignOutButton onTry={signOut.clear} />
            </div>
        </EntryFrame>
    );
}
