import { cn } from '@weavdash/ui/cn';

const STEP = 24;
const COLUMNS = 60;
const ROWS = 4;
const WIDTH = COLUMNS * STEP;
const HEIGHT = 168;

const columnX = (column: number) => column * STEP + STEP / 2;
const rowY = (row: number) => 30 + row * 36;

/** One thread through the whole cloth: along a row, round the end and back along the next. */
const THREAD = [
    `M-12 ${rowY(0)}H${WIDTH - 60}`,
    'a18 18 0 0 1 0 36',
    'H60',
    'a18 18 0 0 0 0 36',
    `H${WIDTH - 60}`,
    'a18 18 0 0 1 0 36',
    'H-12',
].join('');

/** Every second crossing puts the upright thread back on top. */
const ON_TOP = Array.from({ length: COLUMNS }, (_, column) =>
    Array.from({ length: ROWS }, (_row, row) =>
        (row + column) % 2 ? '' : `M${columnX(column)} ${rowY(row) - 9}v18`,
    ).join(''),
).join('');

/** The logo, unrolled: a thread going over and under, in the colours of the interface. Decoration only. */
export function Cloth({ className }: { className?: string }) {
    return (
        <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="xMaxYMid slice"
            aria-hidden="true"
            focusable="false"
            fill="none"
            className={cn('bg-primary', className)}
        >
            <path
                d={Array.from({ length: COLUMNS }, (_, column) => `M${columnX(column)} 0v${HEIGHT}`).join('')}
                className="stroke-background"
                strokeWidth="3"
            />
            <path d={THREAD} className="stroke-primary" strokeWidth="13" />
            <path d={THREAD} className="stroke-progress" strokeWidth="8" />
            <path d={ON_TOP} className="stroke-background" strokeWidth="3" />
        </svg>
    );
}
