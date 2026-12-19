import { Logo, Wordmark } from '@weavdash/ui/logo';
import { Group, Section } from './section';

const SIZES = [
    {
        size: 40,
        name: '2xl',
        font: 'Bricolage',
        sample: 'Good morning, Mara',
        className: 'font-display text-2xl font-bold',
    },
    { size: 28, name: 'xl', font: 'Bricolage', sample: 'Fern & Field', className: 'font-display text-xl font-bold' },
    { size: 20, name: 'lg', font: 'Bricolage', sample: 'Waiting for you', className: 'font-display text-lg font-bold' },
    {
        size: 16,
        name: 'base',
        font: 'Manrope',
        sample: 'They liked the pitch and asked for dates in March.',
        className: 'text-base',
    },
    {
        size: 14,
        name: 'sm',
        font: 'Manrope',
        sample: 'Reply by Thursday. The draft is ready for you to read.',
        className: 'text-sm',
    },
    { size: 12, name: 'xs', font: 'Manrope', sample: 'Last message 2 days ago', className: 'text-xs' },
];

const AMOUNTS = [
    { label: 'Spring lookbook', amount: '€1,450.00' },
    { label: 'Studio visit', amount: '€311.10' },
    { label: 'Recipe series', amount: '€12,080.75' },
];

export function Type() {
    return (
        <Section
            id="type"
            title="Type"
            text="Bricolage Grotesque for names and titles, Manrope for everything you read or use. Six sizes, no more."
        >
            <ul>
                {SIZES.map(({ size, name, font, sample, className }) => (
                    <li
                        key={size}
                        className="grid items-baseline gap-x-10 gap-y-1 border-t border-border-subtle py-4 first:border-t-0 first:pt-0 md:grid-cols-[11rem_minmax(0,1fr)]"
                    >
                        <span className="text-sm text-foreground-muted tabular-nums">
                            <span className="font-semibold text-foreground">{size}</span> {name}, {font}
                        </span>
                        <span className={className}>{sample}</span>
                    </li>
                ))}
            </ul>
            <div className="mt-2 border-t border-border-subtle pt-6">
                <Group title="Amounts" note="Figures of equal width, so that columns line up.">
                    <dl className="max-w-xs text-sm">
                        {AMOUNTS.map(({ label, amount }) => (
                            <div
                                key={label}
                                className="flex justify-between gap-6 border-b border-border-subtle py-2 last:border-b-0"
                            >
                                <dt className="text-foreground-soft">{label}</dt>
                                <dd className="font-semibold tabular-nums">{amount}</dd>
                            </div>
                        ))}
                    </dl>
                </Group>
            </div>
        </Section>
    );
}

export function LogoSection() {
    return (
        <Section
            id="logo"
            title="Logo"
            text="The woven mark keeps its own colours in both accents. The name is set in Bricolage Grotesque."
        >
            <div className="grid overflow-hidden rounded-lg border border-border sm:grid-cols-3">
                <div className="grid min-h-36 place-items-center bg-background p-6">
                    <Wordmark />
                </div>
                <div className="grid min-h-36 place-items-center bg-foreground p-6 text-background">
                    <Wordmark />
                </div>
                <div className="flex min-h-36 items-center justify-center gap-6 bg-surface p-6">
                    <Logo className="size-6" />
                    <Logo className="size-9" />
                    <Logo className="size-16" />
                </div>
            </div>
        </Section>
    );
}
