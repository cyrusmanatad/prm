import type { ComponentProps } from 'react';
import { cn } from './cn';

/** The stages Laravel stores, in order. Supplemental stages keep their own name. */
const STAGES = {
    lead: { label: 'Lead', stitches: 1, color: 'text-stage-lead' },
    pitched: { label: 'Pitched', stitches: 2, color: 'text-stage-pitched' },
    negotiating: { label: 'Negotiating', stitches: 3, color: 'text-stage-negotiating' },
    onboarded: { label: 'Onboarded', stitches: 4, color: 'text-stage-onboarded' },
    active: { label: 'Active', stitches: 5, color: 'text-stage-active' },
    'repeat-client': { label: 'Repeat Client', stitches: 5, color: 'text-stage-active' },
    lost: { label: 'Lost', stitches: 0, color: 'text-stage-lost' },
} as const;

export type StageValue = keyof typeof STAGES;
export const stages = Object.entries(STAGES).map(([value, { label }]) => ({ value: value as StageValue, label }));

/**
 * Five places, with a stitch for each stage reached and a dot where one is still to come, so the position is readable
 * without the colour. A repeat client has a second thread through the stitches; a lost lead has a cut one.
 */
export function StageMark({ stage, className, ...props }: ComponentProps<'svg'> & { stage: StageValue }) {
    const { stitches, color } = STAGES[stage];
    return (
        <svg
            viewBox="0 0 28 12"
            width="28"
            height="12"
            aria-hidden="true"
            focusable="false"
            className={cn('shrink-0', color, className)}
            fill="none"
            strokeLinecap="round"
            {...props}
        >
            {stage === 'lost' ? (
                <path d="M2 6h7M19 6h7M12 9l4-6" stroke="currentColor" strokeWidth="2" />
            ) : (
                [0, 1, 2, 3, 4].map((index) => (
                    <path
                        key={index}
                        d={index < stitches ? `M${2 + index * 5.25} 9.5l3-7` : `M${3.5 + index * 5.25} 6h0`}
                        className={index < stitches ? 'stroke-current' : 'stroke-border-field'}
                        strokeWidth={index < stitches ? 2.5 : 1.75}
                    />
                ))
            )}
            {stage === 'repeat-client' && <path d="M1.5 6h25" className="stroke-progress" strokeWidth="2" />}
        </svg>
    );
}

/** The stage of a lead: its mark and its name. */
export function Stage({
    stage,
    className,
    ...props
}: Omit<ComponentProps<'span'>, 'children'> & { stage: StageValue }) {
    return (
        <span
            className={cn('inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap', className)}
            {...props}
        >
            <StageMark stage={stage} />
            {STAGES[stage].label}
        </span>
    );
}
