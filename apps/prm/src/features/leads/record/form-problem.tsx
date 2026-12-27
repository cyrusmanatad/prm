import { Notice } from '@weavdash/ui/notice';
import type { ReactNode, Ref } from 'react';
import type { Problem } from './problem';

/** What stands above a form after a save that did not work. It gets the focus, so that it comes into view. */
export function FormProblem({
    problem,
    children,
    ref,
}: {
    problem: Problem | null;
    children?: ReactNode;
    ref?: Ref<HTMLDivElement>;
}) {
    if (!problem) return null;
    return (
        <div ref={ref} tabIndex={-1} className="rounded-md">
            <Notice kind={problem.kind} title={problem.title}>
                <p>{problem.text}</p>
                {children}
            </Notice>
        </div>
    );
}
