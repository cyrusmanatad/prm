import { AppLink } from '../../app/app-link';

/** The parts of one area. Each has an address of its own, so they are links. */
export function PartNav({
    label,
    parts,
}: {
    label: string;
    parts: { text: string; href: string; current: boolean; count?: number }[];
}) {
    return (
        <nav
            aria-label={label}
            className="mb-5 flex gap-5 overflow-x-auto border-b border-border [scrollbar-width:thin]"
        >
            {parts.map(({ text, href, current, count }) => (
                <AppLink
                    key={text}
                    href={href}
                    aria-current={current ? 'page' : undefined}
                    className="inline-flex min-h-control min-w-control shrink-0 items-center justify-center gap-2 px-0.5 pb-0.5 text-sm font-semibold whitespace-nowrap text-foreground-soft -outline-offset-2 transition-colors hover:text-primary aria-[current]:border-b-2 aria-[current]:border-primary aria-[current]:pb-0 aria-[current]:text-primary"
                >
                    {text}
                    {count !== undefined && <span className="font-medium tabular-nums">{count}</span>}
                </AppLink>
            ))}
        </nav>
    );
}
