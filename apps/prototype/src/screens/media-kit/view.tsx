import { cn } from '@weavdash/ui/cn';
import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { showMessage } from '../../app/messages';
import { money } from '../shared/format';
import { compact, TEMPLATES, type KitWords } from './model';
import { Picture } from './scenes';
import type { AudienceRow, KitContent, KitImage, SectionKey, Template } from './types';

/** The look of each template. The page is the creator's, so it does not take the accent of the workspace. */
const LOOKS: Record<Template, { page: string; accent: string; button: string; rule: string; soft: string }> = {
    classic: {
        page: 'bg-[#fbf7ef] text-[#221a26]',
        accent: 'text-[#8e1650]',
        button: 'bg-[#8e1650] text-[#fff] hover:bg-[#74103f]',
        rule: 'border-[#e2d6c3]',
        soft: 'text-[#655a68]',
    },
    spotlight: {
        page: 'bg-[#f6f1ea] text-[#241629]',
        accent: 'text-[#f2c879]',
        button: 'bg-[#f2c879] text-[#2a1430] hover:bg-[#f7d99e]',
        rule: 'border-[#ddd0da]',
        soft: 'text-[#64566a]',
    },
    minimal: {
        page: 'bg-[#fff] text-[#1d1b1f]',
        accent: 'text-[#1d1b1f]',
        button: 'bg-[#1d1b1f] text-[#fff] hover:bg-[#423e46]',
        rule: 'border-[#e3e1e4]',
        soft: 'text-[#5f5b63]',
    },
};

interface ViewProps {
    kit: KitContent;
    images: KitImage[];
    words: KitWords;
    /** The address of the contact form. Without it the page is a preview, and nothing in it can be followed. */
    contactHref?: string;
    /** A real page has its title as the first heading. A preview stands inside another page. */
    live?: boolean;
}

/** The public page of a creator, as resources/views/media-kit.blade.php shows it, in one of three looks. */
export function KitView({ kit, images, words, contactHref, live = false }: ViewProps) {
    const { template, title, bio, website, social_links, sections } = kit;
    const look = LOOKS[template];
    const Title = live ? 'h1' : 'h3';
    const spotlight = template === 'spotlight';
    const minimal = template === 'minimal';
    const [first, ...rest] = bio.split(/\n{2,}/).filter(Boolean);
    const shown = sections.portfolio.visible ? images : [];
    /** The first picture opens the page in Spotlight, so it is not shown twice. */
    const cover = spotlight ? shown[0] : undefined;
    const pictures = cover ? shown.slice(1) : shown;

    const parts: Record<SectionKey, ReactNode> = {
        audience: sections.audience.visible && (sections.audience.rows.length > 0 || sections.audience.note) && (
            <Audience rows={sections.audience.rows} note={sections.audience.note} template={template} />
        ),
        portfolio: pictures.length > 0 && <Pictures images={pictures} template={template} />,
        rates: sections.rates.visible &&
            (sections.rates.mode === 'on_request' || sections.rates.packages.length > 0) && (
                <Rates rates={sections.rates} words={words} template={template} />
            ),
        partners: sections.partners.visible && sections.partners.items.length > 0 && (
            <ul
                className={cn(
                    'flex flex-wrap gap-x-8 gap-y-1',
                    minimal ? 'text-lg' : 'font-display text-xl font-bold @3xl:gap-x-12',
                )}
            >
                {sections.partners.items.map(({ name, url }, index) => (
                    <li key={index} className="min-w-0 wrap-anywhere">
                        {url ? (
                            <Out url={url} live={live}>
                                {name}
                                <ArrowUpRight aria-hidden="true" className="ml-1 inline size-[0.75em]" />
                            </Out>
                        ) : (
                            <span className="inline-flex min-h-11 items-center">{name}</span>
                        )}
                    </li>
                ))}
            </ul>
        ),
    };
    const contact = kit.enquiries && (
        <Contact href={contactHref} className={look.button}>
            Get in touch
        </Contact>
    );
    const links = website && (
        <Out url={website} live={live} className="text-sm font-semibold">
            Visit the website
        </Out>
    );
    const intro = (
        <>
            {first && (
                <p
                    className={cn(
                        'wrap-anywhere whitespace-pre-line',
                        minimal ? 'text-lg' : 'text-lg leading-relaxed @3xl:text-xl @3xl:leading-relaxed',
                    )}
                >
                    {first}
                </p>
            )}
            {rest.map((text, index) => (
                <p
                    key={index}
                    className={cn('mt-4 wrap-anywhere whitespace-pre-line', spotlight ? 'text-[#d9cbdc]' : look.soft)}
                >
                    {text}
                </p>
            ))}
            {(contact || links) && (
                <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                    {contact}
                    {links}
                </div>
            )}
        </>
    );
    const name = title || 'Your name';

    return (
        <div className={cn('@container isolate min-h-full font-sans text-base', look.page)}>
            {spotlight ? (
                <header className="bg-[#2a1430] text-[#fbf4ec]">
                    <div className="grid @3xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @3xl:items-stretch">
                        {cover && (
                            <Picture
                                source={cover.source}
                                alt={cover.alt}
                                className="aspect-4/3 size-full object-cover @3xl:order-2 @3xl:aspect-auto @3xl:min-h-136"
                            />
                        )}
                        <div
                            className={cn(
                                // Starts where the text below starts; the picture goes to the edge.
                                'px-6 py-12 @3xl:self-center @3xl:py-20 @3xl:pr-12 @3xl:pl-[max(3rem,calc((100cqw-66rem)/2))]',
                                !cover && '@3xl:col-span-2 @3xl:max-w-5xl',
                            )}
                        >
                            <p className={cn('text-sm font-semibold', look.accent)}>{words.One}</p>
                            <Title
                                tabIndex={live ? -1 : undefined}
                                className="mt-2 mb-6 font-display text-[2.75rem] leading-[1.02] font-extrabold tracking-tight wrap-anywhere outline-none @3xl:text-[4rem]"
                            >
                                {name}
                            </Title>
                            {intro}
                        </div>
                    </div>
                </header>
            ) : (
                <header
                    className={cn(
                        'mx-auto px-6 @3xl:px-12',
                        minimal ? 'max-w-6xl pt-10 pb-10 @3xl:pt-16' : 'max-w-4xl pt-12 pb-4 @3xl:pt-20',
                    )}
                >
                    <div
                        className={cn(
                            minimal && 'grid gap-x-12 gap-y-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]',
                        )}
                    >
                        <div>
                            <p className={cn('text-sm', minimal ? look.soft : `font-semibold ${look.accent}`)}>
                                {words.One}
                            </p>
                            <Title
                                tabIndex={live ? -1 : undefined}
                                className={cn(
                                    'wrap-anywhere outline-none',
                                    minimal
                                        ? 'mt-1 font-sans text-2xl leading-tight font-semibold tracking-tight'
                                        : 'mt-2 mb-6 font-display text-[2.75rem] leading-[1.04] font-extrabold tracking-tight @3xl:text-[4.25rem]',
                                )}
                            >
                                {name}
                            </Title>
                        </div>
                        <div className={cn(!minimal && 'max-w-[38rem]')}>{intro}</div>
                    </div>
                </header>
            )}

            <div
                className={cn(
                    'mx-auto px-6 pb-12 @3xl:px-12 @3xl:pb-20',
                    template === 'classic' ? 'max-w-4xl' : 'max-w-6xl',
                )}
            >
                {TEMPLATES[template].order.map(
                    (key) =>
                        parts[key] && (
                            <Section
                                key={key}
                                live={live}
                                look={template}
                                title={words.sections[key]}
                                // Pictures speak for themselves, so they get the width.
                                full={key === 'portfolio'}
                            >
                                {parts[key]}
                            </Section>
                        ),
                )}
                {social_links.length > 0 && (
                    <Section live={live} look={template} title="Elsewhere">
                        <ul className="flex flex-wrap gap-x-7">
                            {social_links.map(({ label, url }, index) => (
                                <li key={index}>
                                    <Out url={url} live={live} className="font-semibold">
                                        {label}
                                    </Out>
                                </li>
                            ))}
                        </ul>
                    </Section>
                )}
                <p className={cn('mt-12 border-t pt-5 text-sm', look.rule, look.soft)}>Shared with WeavDash</p>
            </div>
        </div>
    );
}

function Section({
    title,
    look,
    full,
    live,
    children,
}: {
    title: string;
    look: Template;
    full?: boolean;
    live: boolean;
    children: ReactNode;
}) {
    const Heading = live ? 'h2' : 'h4';
    if (look === 'minimal') {
        return (
            <section
                className={cn(
                    'mt-8 border-t pt-5 @3xl:mt-12',
                    LOOKS.minimal.rule,
                    !full && 'grid gap-x-12 gap-y-3 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]',
                )}
            >
                <Heading className={cn('font-sans text-base font-semibold', full && 'mb-4')}>{title}</Heading>
                <div className="min-w-0">{children}</div>
            </section>
        );
    }
    return (
        <section className="mt-12 @3xl:mt-16">
            <Heading
                className={cn(
                    'mb-5 font-display font-bold tracking-tight wrap-anywhere hyphens-auto',
                    look === 'spotlight' ? 'text-2xl @3xl:text-[2rem]' : 'text-2xl',
                )}
            >
                {title}
            </Heading>
            {children}
        </section>
    );
}

const details = ({ avg_views, engagement }: AudienceRow) => [
    avg_views !== null && `${compact(avg_views)} average views`,
    engagement !== null && `${engagement}% engagement`,
];

/** The figures are typed in by the creator, so the page never says that they are verified. */
function Audience({ rows, note, template }: { rows: AudienceRow[]; note: string; template: Template }) {
    const { rule, soft } = LOOKS[template];
    const spotlight = template === 'spotlight';
    return (
        <>
            <ul
                className={cn(
                    spotlight ? 'grid gap-x-10 gap-y-8 @xl:grid-cols-2 @3xl:grid-cols-3' : `border-t ${rule}`,
                    template === 'minimal' && '@3xl:border-t-0',
                )}
            >
                {rows.map((row, index) => (
                    <li
                        key={index}
                        className={cn(
                            'min-w-0',
                            spotlight
                                ? 'border-t-4 border-[#2a1430] pt-3'
                                : `flex flex-wrap items-baseline gap-x-6 border-b py-3 ${rule}`,
                        )}
                    >
                        <p className={cn('min-w-0 font-semibold wrap-anywhere', !spotlight && 'flex-1 basis-40')}>
                            {row.platform}
                        </p>
                        {row.followers !== null && (
                            <p
                                className={cn(
                                    'font-display font-extrabold tracking-tight tabular-nums',
                                    spotlight ? 'mt-1 text-[3.25rem] leading-none' : 'text-2xl',
                                )}
                            >
                                {compact(row.followers)}{' '}
                                <span className={cn('font-sans text-sm font-normal tracking-normal', soft)}>
                                    followers
                                </span>
                            </p>
                        )}
                        {details(row).some(Boolean) && (
                            <p className={cn('text-sm', soft, spotlight ? 'mt-2' : 'basis-full')}>
                                {details(row).filter(Boolean).join(', ')}
                            </p>
                        )}
                    </li>
                ))}
            </ul>
            {note && <p className={cn('mt-4 max-w-prose text-sm wrap-anywhere', soft)}>{note}</p>}
        </>
    );
}

function Pictures({ images, template }: { images: KitImage[]; template: Template }) {
    const { soft } = LOOKS[template];
    const minimal = template === 'minimal';
    return (
        <ul className={cn('grid gap-x-5 gap-y-7 @xl:grid-cols-2', minimal && '@3xl:grid-cols-6')}>
            {images.map(({ id, source, alt, caption }, index) => {
                /** An odd picture opens the group, so that the rows end together. */
                const lead = index === 0 && images.length % 2 === 1;
                return (
                    <li
                        key={id}
                        className={cn(
                            'min-w-0',
                            lead && '@xl:col-span-2',
                            minimal && (index < 2 ? '@3xl:col-span-3' : '@3xl:col-span-2'),
                        )}
                    >
                        <figure>
                            <Picture
                                source={source}
                                alt={alt}
                                className={cn(
                                    'w-full object-cover',
                                    lead && !minimal ? 'aspect-4/3 @xl:aspect-2/1' : 'aspect-4/3',
                                    lead && minimal && '@xl:aspect-2/1 @3xl:aspect-4/3',
                                    template === 'classic' && 'rounded-sm',
                                )}
                            />
                            {caption && (
                                <figcaption className={cn('mt-2 text-sm wrap-anywhere', soft)}>{caption}</figcaption>
                            )}
                        </figure>
                    </li>
                );
            })}
        </ul>
    );
}

function Rates({
    rates: { mode, currency, packages },
    words,
    template,
}: {
    rates: KitContent['sections']['rates'];
    words: KitWords;
    template: Template;
}) {
    const { rule, soft } = LOOKS[template];
    const cards = template === 'spotlight';
    if (mode === 'on_request') return <p className="max-w-prose text-lg">{words.onRequest}</p>;
    return (
        <ul
            className={cn(
                cards ? 'grid gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3' : `border-t ${rule}`,
                template === 'minimal' && '@3xl:border-t-0',
            )}
        >
            {packages.map(({ name, price_minor, details: text }, index) => (
                <li
                    key={index}
                    className={cn(
                        'min-w-0 wrap-anywhere',
                        cards
                            ? 'flex flex-col rounded-lg bg-[#fff] p-6'
                            : `grid gap-x-8 gap-y-1 border-b py-5 @xl:grid-cols-[minmax(0,1fr)_auto] ${rule} ${template === 'minimal' ? '@3xl:first:pt-0' : ''}`,
                    )}
                >
                    <p
                        className={cn(
                            'text-lg font-semibold',
                            !cards && template === 'classic' && 'font-display font-bold',
                        )}
                    >
                        {name}
                    </p>
                    <p
                        className={cn(
                            'tabular-nums',
                            price_minor === null
                                ? `${soft} text-base`
                                : 'font-display text-xl font-bold tracking-tight',
                            cards && 'order-3 mt-auto pt-5',
                        )}
                    >
                        {price_minor === null ? 'Price on request' : money({ currency, amount_minor: price_minor })}
                    </p>
                    {text && <p className={cn('max-w-prose whitespace-pre-line', soft, cards && 'mt-2')}>{text}</p>}
                </li>
            ))}
        </ul>
    );
}

/** The button of the contact form. In a preview it only looks like one. */
function Contact({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
    const classes = cn(
        // Without its background, in forced colours, it needs an edge.
        'inline-flex min-h-12 items-center rounded-md px-6 font-semibold outline-offset-4 outline-current transition-colors forced-colors:border',
        className,
    );
    return href ? (
        <AppLink href={href} className={classes}>
            {children}
        </AppLink>
    ) : (
        <span className={classes}>{children}</span>
    );
}

/** A link to somewhere else. The prototype stays where it is and says so. */
function Out({
    url,
    live,
    className,
    children,
}: {
    url: string;
    live: boolean;
    className?: string;
    children: ReactNode;
}) {
    const classes = cn(
        'inline-flex min-h-11 min-w-11 items-center underline decoration-current/35 decoration-1 underline-offset-4 outline-current',
        className,
    );
    if (!live) return <span className={classes}>{children}</span>;
    return (
        <a
            href={url}
            rel="noopener noreferrer nofollow"
            className={cn(classes, 'hover:decoration-current')}
            onClick={(event) => {
                event.preventDefault();
                showMessage({
                    kind: 'done',
                    title: 'The prototype does not open other sites.',
                    text: `This link goes to ${url}`,
                });
            }}
        >
            {children}
        </a>
    );
}
