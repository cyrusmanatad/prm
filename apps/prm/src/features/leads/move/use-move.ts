import { useMoves } from '../api/moves';
import type { Lead, LeadStage } from '../api/schemas.ts';
import { useMoveLead } from '../api/writes';
import { stageName } from '../lib/stage-name';
import { tell } from './tell';

/** What a move means beyond the new stage. The product asks for no confirmation, so it is said afterwards. */
const MEANING: Partial<Record<LeadStage, string>> = {
    lost: 'Its value no longer counts in your totals.',
    onboarded: 'This does not send the onboarding form.',
};

/** Moves leads to another stage and says how it ended. Several can move at once, but each only once at a time. */
export function useMove() {
    const { run } = useMoveLead();
    const moves = useMoves();

    /** `listed` is the stage whose list the lead was moved in. */
    function move(lead: Lead, to: LeadStage, listed: LeadStage = to): Promise<void> {
        const { brand_name: name, stage: from } = lead;
        const text = [MEANING[to], listed !== to && `It is no longer shown under ${stageName(listed)}.`]
            .filter(Boolean)
            .join(' ');
        return tell(run({ lead, stage: to }), {
            done: (latest) => ({
                title: `${name} moved to ${stageName(to)}.`,
                ...(text && { text }),
                ...(latest && { action: { label: 'Move back', run: () => void move(latest, from) } }),
            }),
            failed: `${name} was not moved`,
            unclear: `We do not know whether ${name} was moved`,
            now: ({ stage }) => `Its stage is now ${stageName(stage)}.`,
            again: (latest) => ({ label: `Move to ${stageName(to)}`, run: () => void move(latest, to, listed) }),
        });
    }

    return { move, isMoving: (id: string) => moves.some(({ lead }) => lead.id === id) };
}
