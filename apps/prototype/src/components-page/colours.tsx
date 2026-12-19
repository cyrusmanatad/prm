import { cn } from '@weavdash/ui/cn';
import { Section } from './section';

type Colour = { name: string; use: string; swatch: string };

const GROUPS: { title: string; job: string; colours: Colour[] }[] = [
    {
        title: 'Surfaces',
        job: 'Calm, and only three of them.',
        colours: [
            { name: 'background', use: 'The page', swatch: 'bg-background' },
            { name: 'surface', use: 'An object on the page', swatch: 'bg-surface' },
            { name: 'sunken', use: 'A quiet area inside an object', swatch: 'bg-sunken' },
        ],
    },
    {
        title: 'Ink',
        job: 'Text, from the title to the small print.',
        colours: [
            { name: 'foreground', use: 'Titles and values', swatch: 'bg-foreground' },
            { name: 'foreground-soft', use: 'Running text', swatch: 'bg-foreground-soft' },
            { name: 'foreground-muted', use: 'Hints and labels', swatch: 'bg-foreground-muted' },
        ],
    },
    {
        title: 'Accent',
        job: 'The main action and the place you are in. Nothing else.',
        colours: [
            { name: 'primary', use: 'The main action', swatch: 'bg-primary' },
            { name: 'primary-hover', use: 'The same, under the pointer', swatch: 'bg-primary-hover' },
            { name: 'primary-soft', use: 'Current place', swatch: 'bg-primary-soft' },
            { name: 'primary-wash', use: 'An item under the pointer', swatch: 'bg-primary-wash' },
        ],
    },
    {
        title: 'Marks',
        job: 'Shapes and lines, never text.',
        colours: [
            { name: 'progress', use: 'Mint, for distance covered', swatch: 'bg-progress' },
            { name: 'sand', use: 'Behind initials', swatch: 'bg-sand' },
            { name: 'ring', use: 'Keyboard focus', swatch: 'bg-ring' },
        ],
    },
    {
        title: 'Meaning',
        job: 'A result, a caution or a loss, always with words.',
        colours: [
            { name: 'success', use: 'On success-soft', swatch: 'bg-success border-8 border-success-soft' },
            { name: 'warning', use: 'On warning-soft', swatch: 'bg-warning border-8 border-warning-soft' },
            { name: 'danger', use: 'On danger-soft', swatch: 'bg-danger border-8 border-danger-soft' },
        ],
    },
    {
        title: 'Lines',
        job: 'Borders separate things. Shadows are for layers that float.',
        colours: [
            { name: 'border', use: 'Around an object', swatch: 'bg-border' },
            { name: 'border-subtle', use: 'Between rows', swatch: 'bg-border-subtle' },
            { name: 'border-control', use: 'Around a button', swatch: 'bg-border-control' },
            { name: 'border-field', use: 'Around a text field', swatch: 'bg-border-field' },
        ],
    },
];

export function Colours() {
    return (
        <Section
            id="colour"
            title="Colour"
            text="Each colour has one job. Switch the accent to see what follows it and what stays the same."
        >
            <div className="grid gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
                {GROUPS.map(({ title, job, colours }) => (
                    <div key={title} className="min-w-0 wrap-anywhere">
                        <h3 className="font-sans text-base">{title}</h3>
                        <p className="mt-1 text-sm text-foreground-muted">{job}</p>
                        <ul className="mt-4">
                            {colours.map(({ name, use, swatch }) => (
                                <li key={name} className="flex items-stretch gap-4">
                                    {/* The swatches touch, so that each group reads as one strip. */}
                                    <span
                                        className={cn(
                                            'block w-16 shrink-0 outline-1 -outline-offset-1 outline-foreground/10',
                                            swatch,
                                        )}
                                    />
                                    <span className="flex min-w-0 flex-col py-2.5">
                                        <span className="text-sm font-semibold">{name}</span>
                                        <span className="text-sm text-foreground-muted">{use}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </Section>
    );
}
