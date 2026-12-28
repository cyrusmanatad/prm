import { Notice } from '@weavdash/ui/notice';
import type { Ref } from 'react';
import type { Problem } from '../move/problem';

/** What stands above a form after a save that did not work. It gets the focus, so that it comes into view. */
export function FormProblem({ problem, ref }: { problem: Problem | null; ref?: Ref<HTMLDivElement> }) {
    if (!problem) return null;
    return (
        <div ref={ref} tabIndex={-1} className="rounded-md">
            <Notice kind={problem.kind} title={problem.title}>
                <p>{problem.text}</p>
            </Notice>
        </div>
    );
}
