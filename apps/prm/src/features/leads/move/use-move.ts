import { useRouter } from '@tanstack/react-router';
import { useMoves } from '../api/moves';
import type { Lead, LeadStage } from '../api/schemas.ts';
import { useMoveLead } from '../api/writes';
import { leadSearch, viewOf } from '../lib/search';
import { shortName } from '../lib/short-name';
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
    const router = useRouter();

    /** The person now looks at a table of this stage only. The address knows it before the page does. */
    const isListed = (stage: LeadStage) => {
        const search = leadSearch.parse(router.latestLocation.search);
        return search.stage === stage && viewOf(search) === 'table';
    };

    function move(lead: Lead, to: LeadStage): Promise<void> {
        const { id, brand_name, stage: from } = lead;
        const name = shortName(brand_name);
        // It stands on a button.
        const shorter = shortName(brand_name, 20);
        return tell({ id, name }, run({ lead, stage: to }), {
            done: (latest) => {
                const isGone = to !== from && isListed(from);
                const text = [MEANING[to], isGone && `It is no longer shown under ${stageName(from)}.`]
                    .filter(Boolean)
                    .join(' ');
                return {
                    title: `${name} moved to ${stageName(to)}.`,
                    ...(text && { text }),
                    ...(latest && {
                        action: {
                            label: 'Move back',
                            named: `Move ${shorter} back`,
                            about: shorter,
                            run: () => void move(latest, from),
                        },
                    }),
                };
            },
            failed: `${name} was not moved`,
            unclear: `We do not know whether ${name} was moved`,
            now: ({ stage }) => `Its stage is now ${stageName(stage)}.`,
            again: (latest) => ({
                label: `Move to ${stageName(to)}`,
                about: shorter,
                run: () => void move(latest, to),
            }),
            repeat: () => void move(lead, to),
        });
    }

    return { move, isMoving: (id: string) => moves.some(({ lead }) => lead.id === id) };
}
