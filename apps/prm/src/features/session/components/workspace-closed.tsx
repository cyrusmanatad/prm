import { Button } from '@weavdash/ui/button';
import type { SignedIn, WorkspaceProblem } from '../../../lib/session/session';
import { failureOf } from '../lib/failure';
import { EntryFrame } from './entry-frame';
import { SignOutButton } from './sign-out-button';
import { WorkspaceList } from './workspace-list';

const MIXED_UP = {
    title: 'This workspace was closed',
    text: 'An answer did not belong to it. It was closed so that nothing gets mixed up. You can open it again.',
};
/** Laravel gives the same answer for an unknown workspace and for one of others, so the text cannot tell either. */
const TEXTS: Record<WorkspaceProblem, { title: string; text: string }> = {
    membership_revoked: {
        title: 'You cannot open this workspace',
        text: 'It does not exist, or you do not have access to it. Ask its owner if you think that is wrong.',
    },
    workspace_suspended: {
        title: 'This workspace is suspended',
        text: 'Its records are kept, but nobody can open them now. Contact support.',
    },
    workspace_mismatch: MIXED_UP,
    workspace_required: MIXED_UP,
};

/** Stands in place of a workspace that is not open, and offers the others. */
export function WorkspaceClosed({
    id,
    problem,
    error,
    retry,
    workspaces,
}: {
    id: string;
    problem: WorkspaceProblem | null;
    error?: unknown;
    retry?: (() => void) | undefined;
    workspaces: SignedIn['workspaces'];
}) {
    const failure = failureOf(error);
    const { title, text } = problem
        ? TEXTS[problem]
        : {
              title: 'This workspace could not be opened',
              text: [failure.title, failure.text].filter(Boolean).join(' '),
          };
    const others = workspaces.filter((workspace) => workspace.id !== id);
    return (
        <EntryFrame title={title} intro={<p role="alert">{text}</p>}>
            <div className="flex flex-wrap gap-2">
                {retry && <Button onClick={retry}>Try again</Button>}
                <SignOutButton />
            </div>
            {others.length > 0 && (
                <section className="flex flex-col gap-3">
                    <h2>Your other workspaces</h2>
                    <WorkspaceList workspaces={others} />
                </section>
            )}
        </EntryFrame>
    );
}
