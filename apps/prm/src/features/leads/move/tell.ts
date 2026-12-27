import { clearMessage, currentMessage, showMessage, type Message } from '../../../components/messages/messages';
import type { LeadDetail } from '../api/schemas.ts';
import type { WriteResult } from '../api/writes';
import { isUnclear, reasonOf } from './problem';

/** Waits for a write without a form and says how it ended. The message of the action before makes room at once. */
export async function tell(
    running: Promise<WriteResult<unknown>>,
    says: {
        done: (latest: LeadDetail | null) => Omit<Message, 'kind'>;
        /** What did not happen. */
        failed: string;
        unclear: string;
        /** How it is now. */
        now: (latest: LeadDetail) => string;
        /** After a conflict: does it with the latest version, if the person still wants it. */
        again: (latest: LeadDetail) => NonNullable<Message['action']>;
    },
): Promise<void> {
    clearMessage();
    const result = await running;
    if (result.kind === 'left') return;
    if (result.kind === 'saved') {
        show({ kind: 'done', ...says.done(result.latest) });
        return;
    }
    const { error, latest } = result;
    const now = latest ? says.now(latest) : 'The latest version could not be loaded. Load the page again.';
    if (isUnclear(result)) {
        show({ kind: 'error', title: says.unclear, text: `There was no clear answer. ${now}` });
    } else if (error.code === 'version_conflict') {
        const text = `Someone else changed it first. ${now}`;
        show({ kind: 'conflict', title: says.failed, text, ...(latest && { action: says.again(latest) }) });
    } else {
        show({ kind: 'error', title: says.failed, text: reasonOf(result) });
    }
}

/** A failure that came while this action ran has hardly been read. It stays, and what is new is added to it. */
function show(message: Message): void {
    const failure = currentMessage();
    if (!failure || failure.kind === 'done') {
        showMessage(message);
        return;
    }
    const title = message.title.replace(/[^.]$/, '$&.');
    showMessage({ ...failure, text: [failure.text, title, message.text].filter(Boolean).join(' ') });
}
