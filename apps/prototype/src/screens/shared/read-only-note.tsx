import { Notice } from '@weavdash/ui/notice';

/** Says once, at the top, why nothing can be changed. */
export function ReadOnlyNote({ title, text, paused }: { title: string; text: string; paused?: boolean }) {
    return (
        <div role="note" className="mb-6">
            <Notice kind={paused ? 'paused' : 'read-only'} title={title}>
                <p>{text}</p>
            </Notice>
        </div>
    );
}
