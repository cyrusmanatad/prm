import { cn } from '@weavdash/ui/cn';
import { stages, type StageValue } from '@weavdash/ui/stage';
import type { ComponentProps } from 'react';

/*
 * The one signature element, taken from the logo: a mint thread that goes over and under. It always means the same:
 * the course of something, from its start to where it is now. Decoration beside text that says it in words.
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
            <path d="M14 0v32" className="stroke-surface" strokeWidth="6" />
            <path
                d="M14 0C14 7 23.5 8 23.5 16.5C23.5 22 19 25.5 14 25.5C9 25.5 4.5 22 4.5 17C4.5 9 14 11 14 32"
                className="stroke-progress"
                strokeWidth="4"
            />
            <circle cx="14" cy="17.5" r="3" className={late ? 'fill-danger' : 'fill-transparent'} />
        </svg>
    );
}

/** The thread behind a list. Rows draw their loops and lines over it. */
export function ThreadLine({ className }: { className?: string }) {
    return <span aria-hidden="true" className={cn('absolute w-1 rounded-full bg-progress', className)} />;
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
