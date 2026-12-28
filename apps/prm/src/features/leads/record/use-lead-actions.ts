import { dayAndTime } from '../../../lib/format';
import { shortName } from '../lib/short-name';
import type { LeadDetail } from '../api/schemas.ts';
import { useUpdateLead } from '../api/writes';
import { tell } from '../move/tell';
import { useMove } from '../move/use-move';
import { withNextAction } from './lead-form';

/** The changes that a lead takes without its form. One runs at a time. */
export function useLeadActions(id: string) {
    const { move, isMoving } = useMove();
    const updating = useUpdateLead(id);

    function setNext(lead: LeadDetail, due: Date | null, now: Date): Promise<void> {
        const { version } = lead;
        const name = shortName(lead.brand_name);
        return tell({ id, name }, updating.run({ ...withNextAction(lead, due), version }), {
            done: () => ({ title: nextActionSet(due, now) }),
            failed: `The next action of ${name} was not changed`,
            unclear: `We do not know whether the next action of ${name} was changed`,
            now: (latest) => nextActionIs(latest, now),
            again: (latest) => ({
                label: `Change ${shortName(lead.brand_name, 20)} anyway`,
                run: () => void setNext(latest, due, now),
            }),
        });
    }

    return { move, setNext, isPending: isMoving(id) || updating.isPending };
}

export const nextActionSet = (due: Date | null, now: Date) =>
    due ? `Next action set for ${dayAndTime(due, now)}.` : 'The next action is cleared.';

export const nextActionIs = ({ next_action_due: due }: LeadDetail, now: Date) =>
    due ? `Its next action is now ${dayAndTime(new Date(due), now)}.` : 'It has no next action now.';
