import { Notice } from '@weavdash/ui/notice';

/** Says once, at the top, why nothing can be changed. */
export function ReadOnlyNote() {
    return (
        <div role="note" className="mb-6">
            <Notice kind="read-only" title="You are a viewer here.">
                <p>You can open every record. Others in the workspace change them.</p>
            </Notice>
        </div>
    );
}
