import {
    clearMessage,
    currentMessage,
    showMessage,
    type Action,
    type Message,
} from '../../../components/messages/messages';
import { count } from '../../../lib/format';
import type { LeadDetail } from '../api/schemas.ts';
import type { WriteResult } from '../api/writes';
import { canRepeat, isUnclear, reasonOf } from './problem';

type Lead = { id: string; name: string };

/** One result. `lead` is null for a message that another part of the app showed. */
interface Part {
    lead: Lead | null;
    message: Message;
    /** What its button says beside other results. */
    named?: string;
}

/** `named` says the lead too, for a message about several. */
export type LeadAction = Action & { named: string };

/** The results that belong to the message with this id. It shows the last ones. */
let told: { id: number; parts: Part[] } | null = null;

/**
 * Waits for a write without a form and says how it ended. The message of the action before makes room at once, unless
 * it says that something failed for another lead.
 */
export async function tell(
    /** The lead that is changed. `name` as it is shown. */
    lead: Lead,
    running: Promise<WriteResult<unknown>>,
    says: {
        done: (latest: LeadDetail | null) => Omit<Message, 'kind' | 'action'> & { action?: LeadAction };
        /** What did not happen. */
        failed: string;
        unclear: string;
        /** How it is now. */
        now: (latest: LeadDetail) => string;
        /** After a conflict: does it with the latest version, if the person still wants it. */
        again: (latest: LeadDetail) => Action;
        /** After a refusal that need not last: does the same once more. */
        repeat?: () => void;
    },
): Promise<void> {
    makeRoom(lead);
    const result = await running;
    if (result.kind === 'left') return;
    if (result.kind === 'saved') {
        const done = says.done(result.latest);
        add(lead, { kind: 'done', ...done }, done.action?.named);
        return;
    }
    const { error, latest } = result;
    const now = latest ? says.now(latest) : 'The latest version could not be loaded. Load the page again.';
    if (isUnclear(result)) {
        add(lead, { kind: 'error', title: says.unclear, text: `There was no clear answer. ${now}` });
    } else if (error.code === 'version_conflict') {
        const text = `It was changed in the meantime. ${now}`;
        add(lead, { kind: 'conflict', title: says.failed, text, ...(latest && { action: says.again(latest) }) });
    } else {
        const { repeat } = says;
        add(lead, {
            kind: 'error',
            title: says.failed,
            text: reasonOf(result),
            ...(repeat && canRepeat(result) && { action: { label: 'Try again', about: lead.name, run: repeat } }),
        });
    }
}

const isFailure = ({ message }: Part) => message.kind !== 'done';

function shownParts(): Part[] {
    const message = currentMessage();
    if (!message) return [];
    return told?.id === message.id ? told.parts : [{ lead: null, message }];
}

const without = (parts: Part[], { id }: Lead) => parts.filter(({ lead }) => lead?.id !== id);

function makeRoom(lead: Lead): void {
    const shown = shownParts();
    const others = without(shown, lead);
    if (!others.some(isFailure)) clearMessage();
    else if (others.length < shown.length) show(others);
}

/** The failure of another lead has perhaps not been read yet. It stays, and what is new is added to it. */
function add(lead: Lead, message: Message, named?: string): void {
    show([...without(shownParts(), lead).filter(isFailure), { lead, message, ...(named && { named }) }]);
}

/** Shows the last three results, because more would cover a phone. Each says which lead it is about. */
function show(parts: Part[]): void {
    const last = parts.at(-1);
    if (!last) return;
    if (parts.length === 1) {
        showMessage(last.message);
    } else {
        const shown = parts.slice(-3);
        const more = parts.length - shown.length;
        const [title, ...says] = shown.flatMap((part, index) => {
            const { text } = part.message;
            // The same reason is said once, at the end.
            return [titleOf(part), text === shown[index + 1]?.message.text ? '' : text];
        });
        const { action } = last.message;
        showMessage({
            kind: shown.find(isFailure)?.message.kind ?? 'done',
            title: title!,
            text: [...says, more && `${count(more, 'more change')} had a problem.`].filter(Boolean).join(' '),
            // The newest success can be undone, and its button names the lead. The failures are shown again.
            ...(action &&
                !isFailure(last) && {
                    action: {
                        label: last.named ?? action.label,
                        run: () => {
                            show(parts.slice(0, -1));
                            action.run();
                        },
                    },
                }),
        });
    }
    told = { id: currentMessage()!.id, parts };
}

function titleOf({ lead, message: { title } }: Part): string {
    const named = !lead || title.includes(lead.name) ? title : `${lead.name}: ${title}`;
    return named.replace(/[^.]$/, '$&.');
}
