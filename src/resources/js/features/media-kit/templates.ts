// Media kit templates (D48). The definitions are shared with PHP (App\Support\MediaKitTemplates), so keys, order
// and starter text stay identical in the editor and on the public page.
import definitions from '../../../data/media-kit-templates.json';
import { fromMinor, money, toMinor } from '../pipeline/money';

export type SectionKey = 'audience' | 'portfolio' | 'rates' | 'partners';
export type TemplateKey = 'classic' | 'spotlight' | 'minimal';

/** Stored (and submitted) section data. Prices are canonical minor-unit strings; figures are whole numbers. */
export type AudienceRow = {
    platform: string;
    followers: number | null;
    avg_views: number | null;
    engagement: number | null;
};
export type RatePackage = { name: string; price_minor: string | null; details: string };
export type Sections = {
    portfolio: { visible: boolean };
    audience: { visible: boolean; rows: AudienceRow[]; note: string };
    rates: { visible: boolean; mode: 'packages' | 'on_request'; currency: string; packages: RatePackage[] };
    partners: { visible: boolean; items: { name: string; url: string | null }[] };
};

/** Editor values: numbers and prices are typed as text and converted on save. */
export type AudienceDraft = { platform: string; followers: string; avg_views: string; engagement: string };
export type PackageDraft = { name: string; price: string; details: string };
export type SectionsDraft = {
    portfolio: { visible: boolean };
    audience: { visible: boolean; rows: AudienceDraft[]; note: string };
    rates: { visible: boolean; mode: 'packages' | 'on_request'; currency: string; packages: PackageDraft[] };
    partners: { visible: boolean; items: { name: string; url: string }[] };
};

type Starter = { title: string; bio: string; sections: Sections };
type Template = {
    label: string;
    description: string;
    order: SectionKey[];
    starter: { partner: Starter; professional: Starter };
};

export const templates = definitions.templates as unknown as Record<TemplateKey, Template>;
export const templateKeys = Object.keys(templates) as TemplateKey[];

export const LIMITS = { audience: 8, packages: 6, partners: 24, note: 280, details: 280 } as const;

/** Starter text marks what to replace with square brackets, for example "[Your name]". Same rule as PHP. */
export const PLACEHOLDER = /\[[^[\]\n]{2,120}\]/u;

/** Lower case, single spaces and no closing full stop. Matches MediaKitTemplates::normalizePhrase. */
const normalizePhrase = (value: string) => value.replace(/\s+/gu, ' ').trim().toLowerCase().replace(/\.+$/u, '');

/**
 * Bracketed starter sentences of five or more words. Removing only their brackets still leaves starter text;
 * shorter phrases such as "your name" are left out because a creator may genuinely write them. Same rule as PHP.
 */
export const starterPhrases: string[] = (() => {
    const phrases = new Set<string>();
    const visit = (value: unknown): void => {
        if (typeof value === 'string') {
            for (const match of value.replace(/<[^>]*>/gu, '').matchAll(/\[([^[\]\n]{2,120})\]/gu)) {
                const phrase = normalizePhrase(match[1]);
                if (phrase.split(' ').length >= 5) phrases.add(phrase);
            }
        } else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    };
    Object.values(definitions.templates).forEach((template) => visit(template.starter));
    return [...phrases];
})();

/** Whether a public value still holds starter text: a [bracketed] placeholder or an unchanged starter sentence. */
export function hasStarterText(value: string): boolean {
    if (!value) return false;
    if (PLACEHOLDER.test(value)) return true;
    const text = normalizePhrase(value);
    return starterPhrases.some((phrase) => text.includes(phrase));
}

export function labels(professional: boolean): Record<SectionKey, string> {
    return professional
        ? { audience: 'Audience', portfolio: 'Portfolio', rates: 'Services', partners: 'Clients' }
        : { audience: 'Audience', portfolio: 'Portfolio', rates: 'Rates', partners: 'Brand partners' };
}

export function emptySections(): Sections {
    return {
        portfolio: { visible: false },
        audience: { visible: false, rows: [], note: '' },
        rates: { visible: false, mode: 'packages', currency: 'PHP', packages: [] },
        partners: { visible: false, items: [] },
    };
}

/** Stored sections completed with defaults, as the server's MediaKitTemplates::fromStored does. */
export function fromStored(value: Partial<Sections> | null | undefined): Sections {
    const base = emptySections();
    return {
        portfolio: { visible: value?.portfolio?.visible ?? false },
        audience: { ...base.audience, ...value?.audience, rows: value?.audience?.rows ?? [] },
        rates: { ...base.rates, ...value?.rates, packages: value?.rates?.packages ?? [] },
        partners: { ...base.partners, ...value?.partners, items: value?.partners?.items ?? [] },
    };
}

const text = (value: number | null) => (value === null ? '' : String(value));

export function toDraft(sections: Sections): SectionsDraft {
    return {
        portfolio: { visible: sections.portfolio.visible },
        audience: {
            visible: sections.audience.visible,
            note: sections.audience.note,
            rows: sections.audience.rows.map((row) => ({
                platform: row.platform,
                followers: text(row.followers),
                avg_views: text(row.avg_views),
                engagement: text(row.engagement),
            })),
        },
        rates: {
            visible: sections.rates.visible,
            mode: sections.rates.mode,
            currency: sections.rates.currency,
            packages: sections.rates.packages.map((pkg) => ({
                name: pkg.name,
                price: pkg.price_minor === null ? '' : fromMinor(pkg.price_minor, sections.rates.currency),
                details: pkg.details,
            })),
        },
        partners: {
            visible: sections.partners.visible,
            items: sections.partners.items.map((item) => ({ name: item.name, url: item.url ?? '' })),
        },
    };
}

/** A whole number from text such as "12,400"; null when blank; NaN when not a whole number. */
export function wholeNumber(value: string): number | null {
    const clean = value.replace(/[,\s]/g, '');
    if (!clean) return null;
    return /^\d{1,10}$/.test(clean) ? Number(clean) : Number.NaN;
}

/** Engagement as a percentage with up to two decimals; null when blank; NaN when invalid. */
export function percentage(value: string): number | null {
    const clean = value.replace(/[%\s]/g, '');
    if (!clean) return null;
    return /^\d{1,3}(\.\d{1,2})?$/.test(clean) && Number(clean) <= 100 ? Number(clean) : Number.NaN;
}

/** The minor-unit price for typed text, or null when blank, or undefined when it is not a valid amount. */
export function priceMinor(value: string, currency: string): string | null | undefined {
    const clean = value.replace(/[,\s]/g, '');
    if (!clean) return null;
    const minor = toMinor(clean, currency);
    return minor && minor.length <= 12 ? minor : undefined;
}

/**
 * The submitted sections. Invalid numbers are sent as typed so the server reports them on the right field rather
 * than silently dropping them.
 */
type Loose = string | number | null;
export type SubmittedSections = {
    portfolio: { visible: boolean };
    audience: {
        visible: boolean;
        note: string;
        rows: { platform: string; followers: Loose; avg_views: Loose; engagement: Loose }[];
    };
    rates: {
        visible: boolean;
        mode: string;
        currency: string;
        packages: { name: string; price_minor: string | null; details: string }[];
    };
    partners: { visible: boolean; items: { name: string; url: string | null }[] };
};
export function fromDraft(draft: SectionsDraft): SubmittedSections {
    const number = (value: string, parse: (input: string) => number | null) => {
        const parsed = parse(value);
        return Number.isNaN(parsed) ? value : parsed;
    };
    return {
        portfolio: { visible: draft.portfolio.visible },
        audience: {
            visible: draft.audience.visible,
            note: draft.audience.note.trim(),
            rows: draft.audience.rows.map((row) => ({
                platform: row.platform.trim(),
                followers: number(row.followers, wholeNumber),
                avg_views: number(row.avg_views, wholeNumber),
                engagement: number(row.engagement, percentage),
            })),
        },
        rates: {
            visible: draft.rates.visible,
            mode: draft.rates.mode,
            currency: draft.rates.currency,
            packages: draft.rates.packages.map((pkg) => {
                const minor = priceMinor(pkg.price, draft.rates.currency);
                return {
                    name: pkg.name.trim(),
                    price_minor: minor === undefined ? pkg.price : minor,
                    details: pkg.details.trim(),
                };
            }),
        },
        partners: {
            visible: draft.partners.visible,
            items: draft.partners.items.map((item) => ({ name: item.name.trim(), url: item.url.trim() || null })),
        },
    };
}

/** The draft as the public page would show it, for the preview. Unparseable values are left out. */
export function previewSections(draft: SectionsDraft): Sections {
    const keep = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);
    return {
        portfolio: { visible: draft.portfolio.visible },
        audience: {
            visible: draft.audience.visible,
            note: draft.audience.note.trim(),
            rows: draft.audience.rows.map((row) => ({
                platform: row.platform.trim(),
                followers: keep(wholeNumber(row.followers)),
                avg_views: keep(wholeNumber(row.avg_views)),
                engagement: keep(percentage(row.engagement)),
            })),
        },
        rates: {
            visible: draft.rates.visible,
            mode: draft.rates.mode,
            currency: draft.rates.currency,
            packages: draft.rates.packages.map((pkg) => ({
                name: pkg.name.trim(),
                price_minor: priceMinor(pkg.price, draft.rates.currency) ?? null,
                details: pkg.details.trim(),
            })),
        },
        partners: {
            visible: draft.partners.visible,
            items: draft.partners.items.map((item) => ({ name: item.name.trim(), url: item.url.trim() || null })),
        },
    };
}

/** Fields that still contain starter text, named as the server names them. */
export function placeholders(title: string, bioText: string, draft: SectionsDraft, professional: boolean): string[] {
    const has = hasStarterText;
    const label = labels(professional);
    const found: string[] = [];
    if (has(title)) found.push('Public title');
    if (has(bioText)) found.push('Public introduction');
    const { audience, rates, partners } = draft;
    if (audience.visible && (has(audience.note) || audience.rows.some((row) => has(row.platform))))
        found.push(label.audience);
    if (rates.visible && rates.mode === 'packages' && rates.packages.some((pkg) => has(pkg.name) || has(pkg.details)))
        found.push(label.rates);
    if (partners.visible && partners.items.some((item) => has(item.name))) found.push(label.partners);
    return found;
}

/** Whole numbers in a compact form, for example 12.4K. Matches MediaKitTemplates::compact. */
export function compact(value: number): string {
    for (const [size, suffix] of [
        [1_000_000_000, 'B'],
        [1_000_000, 'M'],
        [1_000, 'K'],
    ] as const) {
        if (value >= size) {
            const digits = value >= size * 100 ? 0 : 1;
            return `${Number((value / size).toFixed(digits))}${suffix}`;
        }
    }
    return String(value);
}

export const price = (minor: string, currency: string) => money(minor, currency);
