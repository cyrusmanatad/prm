import { fromMinor, toMinor } from '../leads/model';
import { count } from '../shared/format';
import {
    IMAGE_LIMIT,
    IMAGE_SIZE,
    type Kit,
    type KitContent,
    type KitImage,
    type LeadLink,
    type SectionKey,
    type Template,
} from './types';

/** App\Support\MediaKitTemplates: the order of the sections belongs to the template. */
export const TEMPLATES: Record<Template, { name: string; text: string; order: SectionKey[] }> = {
    classic: {
        name: 'Classic',
        text: 'One calm column on warm paper.',
        order: ['audience', 'portfolio', 'rates', 'partners'],
    },
    spotlight: {
        name: 'Spotlight',
        text: 'A bold opening with your figures up front.',
        order: ['audience', 'portfolio', 'partners', 'rates'],
    },
    minimal: {
        name: 'Minimal',
        text: 'White and simple. Pictures first.',
        order: ['portfolio', 'rates', 'partners', 'audience'],
    },
};

/** The words of a Partner and of a Professional for the same page. */
export const kitWords = (professional: boolean) =>
    professional
        ? {
              one: 'portfolio',
              One: 'Portfolio',
              page: 'portfolio',
              /** What an enquiry becomes. */
              lead: 'client',
              sections: { audience: 'Audience', portfolio: 'Work', rates: 'Services', partners: 'Clients' },
              onRequest: 'Pricing on request. Get in touch to talk about your project.',
          }
        : {
              one: 'media kit',
              One: 'Media kit',
              page: 'media-kit',
              lead: 'lead',
              sections: { audience: 'Audience', portfolio: 'Work', rates: 'Rates', partners: 'Brand partners' },
              onRequest: 'Rates on request. Get in touch to talk about your campaign.',
          };
export type KitWords = ReturnType<typeof kitWords>;

export const emptyKit = (title = ''): KitContent => ({
    title,
    bio: '',
    website: '',
    social_links: [],
    template: 'classic',
    enquiries: false,
    sections: {
        audience: { visible: false, rows: [], note: '' },
        portfolio: { visible: true },
        rates: { visible: false, mode: 'packages', currency: 'EUR', packages: [] },
        partners: { visible: false, items: [] },
    },
});

/** Text in brackets must be replaced before the page can be published. */
export const starterKit = (professional: boolean): KitContent => ({
    ...emptyKit('[Your name or studio]'),
    bio: professional
        ? '[What you do and for whom, in one sentence.]\n\n[What working with you is like, and where you work.]'
        : '[What you make and who it is for, in one sentence.]\n\n[What makes your work different, and where you live.]',
    sections: {
        audience: {
            visible: !professional,
            rows: professional ? [] : [{ platform: '[Platform]', followers: null, avg_views: null, engagement: null }],
            note: '',
        },
        portfolio: { visible: true },
        rates: {
            visible: true,
            mode: 'packages',
            currency: 'EUR',
            packages: [{ name: '[Name of a package]', price_minor: null, details: '[What is in it]' }],
        },
        partners: { visible: false, items: [] },
    },
});

const PLACEHOLDER = /\[[^[\]\n]{2,120}\]/;
/** The parts that still hold starter text. Only what visitors would see counts. */
export function starterLeft(kit: KitContent, words: KitWords): string[] {
    const { audience, rates, partners } = kit.sections;
    const has = (...texts: string[]) => texts.some((text) => PLACEHOLDER.test(text));
    return [
        has(kit.title) && 'Title',
        has(kit.bio) && 'Introduction',
        audience.visible &&
            has(audience.note, ...audience.rows.map(({ platform }) => platform)) &&
            words.sections.audience,
        rates.visible &&
            rates.mode === 'packages' &&
            has(...rates.packages.flatMap(({ name, details }) => [name, details])) &&
            words.sections.rates,
        partners.visible && has(...partners.items.map(({ name }) => name)) && words.sections.partners,
    ].filter((name) => name !== false);
}

/** Exactly what becomes public, for the question before it is published. */
export function visibleParts(kit: KitContent, images: KitImage[], words: KitWords): string[] {
    const { audience, portfolio, rates, partners } = kit.sections;
    const names = words.sections;
    const platforms = audience.rows.length && count(audience.rows.length, 'platform');
    const pictures = images.filter(({ scan_state }) => scan_state === 'clean').length;
    const priced = rates.packages.filter(({ price_minor }) => price_minor !== null).length;
    const prices =
        priced === rates.packages.length
            ? priced === 1
                ? 'with a price'
                : 'with prices'
            : priced
              ? `${priced} with a price`
              : 'with “Price on request”';
    return [
        kit.bio ? 'Your title and introduction' : 'Your title',
        kit.website && 'Your website',
        audience.visible &&
            (platforms || audience.note) &&
            `${names.audience}: ${[platforms, audience.note && 'your note'].filter(Boolean).join(' and ')}`,
        portfolio.visible && pictures > 0 && `${names.portfolio}: ${count(pictures, 'picture')}`,
        rates.visible &&
            (rates.mode === 'on_request'
                ? `${names.rates}: on request`
                : rates.packages.length > 0 && `${names.rates}: ${count(rates.packages.length, 'package')}, ${prices}`),
        partners.visible && partners.items.length > 0 && `${names.partners}: ${count(partners.items.length, 'name')}`,
        kit.social_links.length > 0 && `Elsewhere: ${count(kit.social_links.length, 'link')}`,
        kit.enquiries && 'A contact form',
    ].filter((part): part is string => Boolean(part));
}

/* What the editor holds: numbers and prices as they are typed. */

export interface KitForm extends Omit<KitContent, 'sections'> {
    sections: {
        audience: {
            visible: boolean;
            rows: { key: number; platform: string; followers: string; avg_views: string; engagement: string }[];
            note: string;
        };
        portfolio: { visible: boolean };
        rates: {
            visible: boolean;
            mode: 'packages' | 'on_request';
            currency: string;
            packages: { key: number; name: string; price: string; details: string }[];
        };
        partners: { visible: boolean; items: { key: number; name: string; url: string }[] };
    };
    social_links: { key: number; label: string; url: string }[];
}

let keys = 0;
export const nextKey = () => (keys += 1);
const typed = (value: number | null) => (value === null ? '' : String(value));

export const formOfKit = ({
    title,
    bio,
    website,
    social_links,
    template,
    enquiries,
    sections,
}: KitContent): KitForm => ({
    title,
    bio,
    website,
    template,
    enquiries,
    social_links: social_links.map((row) => ({ ...row, key: nextKey() })),
    sections: {
        audience: {
            ...sections.audience,
            rows: sections.audience.rows.map(({ platform, followers, avg_views, engagement }) => ({
                key: nextKey(),
                platform,
                followers: typed(followers),
                avg_views: typed(avg_views),
                engagement: typed(engagement),
            })),
        },
        portfolio: sections.portfolio,
        rates: {
            ...sections.rates,
            packages: sections.rates.packages.map(({ name, price_minor, details }) => ({
                key: nextKey(),
                name,
                price: price_minor === null ? '' : fromMinor(price_minor, sections.rates.currency),
                details,
            })),
        },
        partners: {
            ...sections.partners,
            items: sections.partners.items.map((row) => ({ ...row, key: nextKey() })),
        },
    },
});

const whole = (text: string) => {
    const digits = text.trim().replace(/[,\s]/g, '');
    return /^\d{1,10}$/.test(digits) ? Number(digits) : null;
};
const percent = (text: string) => (/^\d{1,3}(\.\d{1,2})?$/.test(text.trim()) ? Number(text) : null);

/** What the form means, for the preview and the save. What cannot be read counts as empty. */
export const kitOf = ({ title, bio, website, social_links, template, enquiries, sections }: KitForm): KitContent => ({
    title: title.trim(),
    bio: bio.trim(),
    website: website.trim(),
    template,
    enquiries,
    social_links: social_links.map(({ label, url }) => ({ label: label.trim(), url: url.trim() })),
    sections: {
        audience: {
            visible: sections.audience.visible,
            note: sections.audience.note.trim(),
            rows: sections.audience.rows.map(({ platform, followers, avg_views, engagement }) => ({
                platform: platform.trim(),
                followers: whole(followers),
                avg_views: whole(avg_views),
                engagement: percent(engagement),
            })),
        },
        portfolio: sections.portfolio,
        rates: {
            visible: sections.rates.visible,
            mode: sections.rates.mode,
            currency: sections.rates.currency,
            packages: sections.rates.packages.map(({ name, price, details }) => ({
                name: name.trim(),
                price_minor: price.trim() ? toMinor(price, sections.rates.currency) : null,
                details: details.trim(),
            })),
        },
        partners: {
            visible: sections.partners.visible,
            items: sections.partners.items.map(({ name, url }) => ({ name: name.trim(), url: url.trim() })),
        },
    },
});
export const sameKit = (a: KitForm, b: KitForm) => JSON.stringify(kitOf(a)) === JSON.stringify(kitOf(b));
export const contentOf = ({ published: _published, version: _version, ...content }: Kit): KitContent => content;

const isUrl = (url: string) => /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url.trim());
const URL_ERROR = 'Start with https://, such as https://example.com.';

/** Errors by the key of a field: `title`, or `rates.3.price` with the key of the row. */
export function checkKit(form: KitForm): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!form.title.trim()) errors.title = 'Enter a title, such as your name.';
    else if (form.title.length > 160) errors.title = 'Use 160 characters or fewer.';
    if (form.bio.length > 5000) errors.bio = 'Use 5,000 characters or fewer.';
    if (form.website.trim() && !isUrl(form.website)) errors.website = URL_ERROR;
    for (const { key, platform, followers, avg_views, engagement } of form.sections.audience.rows) {
        if (!platform.trim()) errors[`audience.${key}.platform`] = 'Enter the name of the platform.';
        if (followers.trim() && whole(followers) === null)
            errors[`audience.${key}.followers`] = 'Enter a whole number.';
        if (avg_views.trim() && whole(avg_views) === null)
            errors[`audience.${key}.avg_views`] = 'Enter a whole number.';
        if (engagement.trim() && (percent(engagement) === null || Number(engagement) > 100))
            errors[`audience.${key}.engagement`] = 'Enter a number up to 100.';
    }
    if (form.sections.audience.note.length > 280) errors['audience.note'] = 'Use 280 characters or fewer.';
    for (const { key, name, price, details } of form.sections.rates.packages) {
        if (!name.trim()) errors[`rates.${key}.name`] = 'Enter a name.';
        if (price.trim() && toMinor(price, form.sections.rates.currency) === null)
            errors[`rates.${key}.price`] = 'Enter an amount, such as 450.';
        if (details.length > 280) errors[`rates.${key}.details`] = 'Use 280 characters or fewer.';
    }
    for (const { key, name, url } of form.sections.partners.items) {
        if (!name.trim()) errors[`partners.${key}.name`] = 'Enter a name.';
        if (url.trim() && !isUrl(url)) errors[`partners.${key}.url`] = URL_ERROR;
    }
    for (const { key, label, url } of form.social_links) {
        if (!label.trim()) errors[`social.${key}.label`] = 'Enter a name.';
        if (!isUrl(url)) errors[`social.${key}.url`] = URL_ERROR;
    }
    return errors;
}

/** 48200 becomes 48.2K, as the public page writes it. */
export const compact = (value: number) =>
    new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export function checkImage({ name, size, type }: { name: string; size: number; type: string }, present: number) {
    if (present >= IMAGE_LIMIT) return `You can have up to ${IMAGE_LIMIT} pictures. Remove one first.`;
    if (!/^image\/(jpeg|png)$/.test(type)) return `${name} is not a JPEG or PNG picture.`;
    if (size > IMAGE_SIZE) return `${name} is larger than 5 MB.`;
    return undefined;
}

export type LinkState = 'active' | 'expired' | 'revoked';
export const linkState = ({ revoked_at, expires_at }: LeadLink, now: Date): LinkState =>
    revoked_at ? 'revoked' : new Date(expires_at) <= now ? 'expired' : 'active';
export const LINK_FILTERS = { active: 'Active', expired: 'Expired', revoked: 'Revoked', all: 'All' } as const;

/** GET /media-kit?status=: lead links, newest first. */
export function listLinks(all: LeadLink[], show: string | undefined, now: Date) {
    const filter = show && show in LINK_FILTERS ? (show as keyof typeof LINK_FILTERS) : 'active';
    const of = (state: LinkState) => all.filter((link) => linkState(link, now) === state);
    const rows = { active: of('active'), expired: of('expired'), revoked: of('revoked'), all };
    return {
        filter,
        rows: rows[filter],
        counts: Object.fromEntries(Object.entries(rows).map(([key, list]) => [key, list.length])) as Record<
            keyof typeof LINK_FILTERS,
            number
        >,
    };
}

/* Two people can change a kit. Its parts are compared one by one. */

const PARTS: { name: string; of: (form: KitForm) => unknown; take: (to: KitForm, from: KitForm) => KitForm }[] = [
    { name: 'the look', of: (kit) => kit.template, take: (to, { template }) => ({ ...to, template }) },
    { name: 'the title', of: (kit) => kit.title, take: (to, { title }) => ({ ...to, title }) },
    { name: 'the introduction', of: (kit) => kit.bio, take: (to, { bio }) => ({ ...to, bio }) },
    { name: 'the website', of: (kit) => kit.website, take: (to, { website }) => ({ ...to, website }) },
    { name: 'the contact form', of: (kit) => kit.enquiries, take: (to, { enquiries }) => ({ ...to, enquiries }) },
    {
        name: 'the other accounts',
        of: (kit) => kitOf(kit).social_links,
        take: (to, { social_links }) => ({ ...to, social_links }),
    },
    ...(['audience', 'portfolio', 'rates', 'partners'] as const).map((key) => ({
        name: { audience: 'the audience', portfolio: 'the pictures', rates: 'the rates', partners: 'the names' }[key],
        of: (kit: KitForm) => kitOf(kit).sections[key],
        take: (to: KitForm, from: KitForm) => ({ ...to, sections: { ...to.sections, [key]: from.sections[key] } }),
    })),
];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What was not touched takes the latest. What both changed keeps what was typed, and its name is returned. */
export function mergeKit(base: KitForm, mine: KitForm, latest: KitForm): { form: KitForm; clashes: string[] } {
    let form = mine;
    const clashes: string[] = [];
    for (const { name, of, take } of PARTS) {
        if (same(of(latest), of(base)) || same(of(latest), of(mine))) continue;
        if (same(of(mine), of(base))) form = take(form, latest);
        else clashes.push(name);
    }
    return { form, clashes };
}
