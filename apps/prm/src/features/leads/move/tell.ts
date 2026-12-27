import { clearMessage, currentMessage, showMessage, type Message } from '../../../components/messages/messages';
import type { LeadDetail } from '../api/schemas.ts';
import type { WriteResult } from '../api/writes';
import { isUnclear, reasonOf } from './problem';

type Lead = { id: string; name: string };

/** One result. `lead` is null for a message that another part of the app showed. */
interface Part {
    lead: Lead | null;
    message: Message;
}

/** The results in the message that has this id. */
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
    makeRoom(lead);
    const result = await running;
    if (result.kind === 'left') return;
    if (result.kind === 'saved') {
        add(lead, { kind: 'done', ...says.done(result.latest) });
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
        add(lead, { kind: 'error', title: says.failed, text: reasonOf(result) });
    }
}

const isFailure = ({ message }: Part) => message.kind !== 'done';

function shownParts(): Part[] {
    const message = currentMessage();
    if (!message) return [];
    return told?.id === message.id ? told.parts : [{ lead: null, message }];
}

function makeRoom({ id }: Lead): void {
    const shown = shownParts();
    const others = shown.filter(({ lead }) => lead?.id !== id);
    if (!others.some(isFailure)) clearMessage();
    else if (others.length < shown.length) show(others);
}

/** A failure of another lead has perhaps not been read yet. It stays, and what is new is added to it. */
function add(lead: Lead, message: Message): void {
    const others = shownParts().filter((part) => part.lead?.id !== lead.id);
    if (!others.some(isFailure)) others.length = 0;
    // More than three results would cover a phone. The oldest success goes first, then the oldest failure.
    while (others.length > 2)
        others.splice(
            Math.max(
                0,
                others.findIndex((part) => !isFailure(part)),
            ),
            1,
        );
    show([...others, { lead, message }]);
}

/** Several results have no button, because it would belong to one of them only. Each says which lead it is about. */
function show(parts: Part[]): void {
    const [first, ...others] = parts;
    if (!first) return;
    if (!others.length) {
        showMessage(first.message);
    } else {
        const says = others.flatMap((part) => [titleOf(part), part.message.text]);
        showMessage({
            kind: parts.find(isFailure)?.message.kind ?? 'done',
            title: titleOf(first),
            text: [first.message.text, ...says].filter(Boolean).join(' '),
        });
    }
    told = { id: currentMessage()!.id, parts };
}

function titleOf({ lead, message: { title } }: Part): string {
    const named = !lead || title.includes(lead.name) ? title : `${lead.name}: ${title}`;
    return named.replace(/[^.]$/, '$&.');
}
