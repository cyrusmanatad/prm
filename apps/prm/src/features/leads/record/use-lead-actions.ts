import { showMessage, type Message } from '../../../components/messages/messages';
import { dayAndTime } from '../../../lib/format';
import type { LeadDetail, LeadStage } from '../api/schemas.ts';
import { useMoveLead, useUpdateLead, type WriteResult } from '../api/writes';
import { stageName } from './history';
import { withNextAction } from './lead-form';
import { isUnclear, reasonOf } from './problem';

/** What a move means beyond the new stage. The product asks for no confirmation, so it is said afterwards. */
const MEANING: Partial<Record<LeadStage, string>> = {
    lost: 'Its value no longer counts in your totals.',
    onboarded: 'This does not send the onboarding form.',
};

/** Says how a write without a form ended. */
function tell(
    result: WriteResult<unknown>,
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
): void {
    if (result.kind === 'left') return;
    if (result.kind === 'saved') {
        showMessage({ kind: 'done', ...says.done(result.latest) });
        return;
    }
    const { error, latest } = result;
    const now = latest ? says.now(latest) : 'The latest version could not be loaded. Load the page again.';
    if (isUnclear(result)) {
        showMessage({ kind: 'error', title: says.unclear, text: `There was no clear answer. ${now}` });
    } else if (error.code === 'version_conflict') {
        const text = `Someone else changed it first. ${now}`;
        showMessage({ kind: 'conflict', title: says.failed, text, ...(latest && { action: says.again(latest) }) });
    } else {
        showMessage({ kind: 'error', title: says.failed, text: reasonOf(result) });
    }
}

/** The changes that a lead takes without its form. One runs at a time. */
export function useLeadActions(id: string) {
    const moving = useMoveLead(id);
    const updating = useUpdateLead(id);

    async function move(lead: LeadDetail, to: LeadStage): Promise<void> {
        const { brand_name: name, stage: from, version } = lead;
        tell(await moving.run({ stage: to, version }), {
            done: (latest) => ({
                title: `${name} moved to ${stageName(to)}.`,
                ...(MEANING[to] && { text: MEANING[to] }),
                ...(latest && { action: { label: 'Move back', run: () => void move(latest, from) } }),
            }),
            failed: `${name} was not moved`,
            unclear: `We do not know whether ${name} was moved`,
            now: ({ stage }) => `Its stage is now ${stageName(stage)}.`,
            again: (latest) => ({ label: `Move to ${stageName(to)}`, run: () => void move(latest, to) }),
        });
    }

    async function setNext(lead: LeadDetail, due: Date | null, now: Date): Promise<void> {
        const { brand_name: name, version } = lead;
        tell(await updating.run({ ...withNextAction(lead, due), version }), {
            done: () => ({ title: nextActionSet(due, now) }),
            failed: `The next action of ${name} was not changed`,
            unclear: `We do not know whether the next action of ${name} was changed`,
            now: (latest) => nextActionIs(latest, now),
            again: (latest) => ({ label: 'Change it anyway', run: () => void setNext(latest, due, now) }),
        });
    }

    return { move, setNext, isPending: moving.isPending || updating.isPending };
}

export const nextActionSet = (due: Date | null, now: Date) =>
    due ? `Next action set for ${dayAndTime(due, now)}.` : 'The next action is cleared.';

export const nextActionIs = ({ next_action_due: due }: LeadDetail, now: Date) =>
    due ? `Its next action is now ${dayAndTime(new Date(due), now)}.` : 'It has no next action now.';
