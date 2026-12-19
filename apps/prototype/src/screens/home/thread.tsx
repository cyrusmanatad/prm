import { cn } from '@weavdash/ui/cn';
import { stages, type StageValue } from '@weavdash/ui/stage';
import type { ComponentProps } from 'react';

/*
 * The one signature element, taken from the logo: a mint thread that goes over and under. In a relationship drawing it
 * means how far that relationship has come. In a list it is thinner and only leads the eye from one item to the next;
 * it does not say that the items belong together. It is decoration: the text beside it says everything in words.
 */

/** The place where the thread loops round an entry of a list. */
export function Loop({ late, className }: { late?: boolean; className?: string }) {
    return (
        <svg
            viewBox="0 0 28 32"
            width="28"
            height="32"
            aria-hidden="true"
            focusable="false"
            fill="none"
            strokeLinecap="round"
            className={cn('relative shrink-0', className)}
        >
            <path d="M14 4v24" className="stroke-surface" strokeWidth="5" />
            <path
                d="M14 2C14 9 20.5 9.5 20.5 16C20.5 20 17.5 22.5 14 22.5C10.5 22.5 7.5 20 7.5 16.5C7.5 11 14 13 14 30"
                className="stroke-progress"
                strokeWidth="2"
            />
            <circle cx="14" cy="16.5" r="2.5" className={late ? 'fill-danger' : 'fill-transparent'} />
        </svg>
    );
}

/** The thread behind a list. Rows draw their loops and lines over it. */
export function ThreadLine({ className }: { className?: string }) {
    return <span aria-hidden="true" className={cn('absolute ml-px w-0.5 rounded-full bg-progress', className)} />;
}

const WARPS = stages.filter(({ value }) => value !== 'repeat-client' && value !== 'lost').map(({ value }) => value);
const GAP = 22;
const x = (index: number) => 10 + index * GAP;

/** From the start to the upright line `last`, one wave between two lines. */
function wave(last: number) {
    let path = 'M0 14';
    for (let index = 0; index <= last; index += 1) {
        const from = index ? x(index - 1) : 0;
        const bend = index % 2 ? -5 : 5;
        path += `Q${(from + x(index)) / 2} ${14 + bend} ${x(index)} 14`;
    }
    return path;
}

/**
 * How far one relationship has come: five upright lines for the five stages, and the thread woven through those that
 * were reached. The thread of a repeat client turns at the end and comes back; that of a lost lead is cut.
 */
export function RelationshipThread({ stage, className, ...props }: ComponentProps<'svg'> & { stage: StageValue }) {
    const reached = stage === 'lost' ? 0 : stage === 'repeat-client' ? WARPS.length - 1 : WARPS.indexOf(stage);
    const end = x(reached);
    const tail =
        stage === 'repeat-client'
            ? `C${end + 16} 14 ${end + 16} 23 ${end} 23H4`
            : stage === 'lost'
              ? 'h6'
              : `Q${end + 8} 14 ${end + 13} 5`;
    return (
        <svg
            viewBox="0 0 116 28"
            width="116"
            height="28"
            aria-hidden="true"
            focusable="false"
            fill="none"
            strokeLinecap="round"
            className={cn('shrink-0', className)}
            {...props}
        >
            {WARPS.map((value, index) => (
                <path key={value} d={`M${x(index)} 3v22`} className="stroke-border-control" strokeWidth="2.5" />
            ))}
            <path d={wave(reached) + tail} className="stroke-surface" strokeWidth="7" />
            <path d={wave(reached) + tail} className="stroke-progress" strokeWidth="4" />
            {stage === 'lost' && <path d={`M${end + 12} 14h4m4 0h1`} className="stroke-progress" strokeWidth="4" />}
            {WARPS.map(
                (value, index) =>
                    index % 2 === 1 &&
                    index <= reached && (
                        <path key={value} d={`M${x(index)} 9v10`} className="stroke-border-control" strokeWidth="2.5" />
                    ),
            )}
        </svg>
    );
}
