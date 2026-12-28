import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import type { Words } from '../lib/words';
import type { Problem } from '../move/problem';
import { ReadOnlyNote } from './states';

/** Whether an open form can be saved, as the last answer about leads says. */
export interface Access {
    /** Null after a change of the role, until Laravel has said what the new one may do. */
    canWrite: boolean | null;
    /** Laravel could not be asked. */
    failed: boolean;
    retry: () => void;
}

export const accessOf = (
    { error, isFetching, refetch }: { error: unknown; isFetching: boolean; refetch: () => unknown },
    canWrite: boolean | undefined,
): Access => ({
    canWrite: canWrite ?? null,
    failed: canWrite === undefined && error !== null && !isFetching,
    retry: () => void refetch(),
});

/** Inside a form: why it cannot be saved. */
export function AccessNote({ access: { canWrite, failed, retry }, words }: { access: Access; words: Words }) {
    if (canWrite === false) return <ReadOnlyNote words={words} />;
    if (!failed) return null;
    return (
        <Notice
            kind="error"
            title="We could not check what you may do now"
            actions={
                <Button
                    variant="secondary"
                    onClick={({ currentTarget: { form } }) => {
                        // The button goes away with this note.
                        form?.querySelector('input')?.focus();
                        retry();
                    }}
                >
                    Check again
                </Button>
            }
        >
            <p>Your role changed. What you typed is still here.</p>
        </Notice>
    );
}

/** For the button that saves. It keeps the focus while the role is looked up. */
export const saveButton = ({ canWrite, failed }: Access, pending: boolean) => ({
    pending: pending || (canWrite === null && !failed),
    disabled: !pending && (canWrite === false || failed),
});

/** What screen readers hear of it. */
export const accessStatus = ({ canWrite, failed }: Access) =>
    canWrite === false
        ? 'You can no longer save. What you typed is still here.'
        : canWrite === null && !failed
          ? 'Checking what you may do now…'
          : '';

/** The answer to a save of the old role does not count any more, so it is not told how it ended. */
export const roleChanged = (title: string, check: string): Problem => ({
    kind: 'error',
    title,
    text: `Your role changed while it was being saved. What you typed is still here. ${check}`,
});
