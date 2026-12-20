/** Everything that can be switched in the prototype. The URL holds it, so that a view can be shared and tested. */
export const EXPERIENCES = ['partner', 'brand', 'professional'] as const;
export type Experience = (typeof EXPERIENCES)[number];

/** The first choice is the default and is left out of the URL. */
export const CHOICES = {
    role: ['owner', 'admin', 'manager', 'member', 'viewer'],
    data: ['normal', 'empty', 'busy'],
    state: ['normal', 'loading', 'error', 'paused'],
    accent: ['purple', 'burgundy'],
    nav: ['sidebar', 'rail'],
    home: ['queue', 'balanced'],
    /** A partner of a Brand, or a Brand of a partner: its parts behind tabs, or below each other. */
    record: ['tabs', 'page'],
    /** What happens to the next write. The address loses it again when that has happened. */
    save: ['works', 'fails', 'conflict'],
    /** Only a Professional has a plan with limits. */
    plan: ['room', 'full'],
    /** How a client fills in the onboarding form. */
    form: ['page', 'steps'],
} as const;

type Choices = typeof CHOICES;
export type ViewKey = keyof Choices;
export type View = { [Key in ViewKey]: Choices[Key][number] } & { workspace?: string };
export type ViewSearch = Partial<View>;
export type Role = View['role'];
export type Volume = View['data'];

const KEYS = Object.keys(CHOICES) as ViewKey[];
const DEFAULTS: View = {
    role: 'owner',
    data: 'normal',
    state: 'normal',
    accent: 'purple',
    nav: 'sidebar',
    home: 'queue',
    record: 'tabs',
    save: 'works',
    plan: 'room',
    form: 'page',
};

export const isExperience = (value: string): value is Experience => (EXPERIENCES as readonly string[]).includes(value);

/** Keeps the known choices that differ from the default. Anything else in the address is dropped. */
export function parseSearch(search: Record<string, unknown>): ViewSearch {
    const known = KEYS.filter((key) => {
        const choices: readonly unknown[] = CHOICES[key];
        return choices.includes(search[key]) && search[key] !== choices[0];
    });
    return {
        ...(Object.fromEntries(known.map((key) => [key, search[key]])) as ViewSearch),
        ...(typeof search.workspace === 'string' && { workspace: search.workspace }),
    };
}

export function viewOf(search: ViewSearch): View {
    return { ...DEFAULTS, ...search };
}

/** The address of a page in the same view. */
export function viewHref(path: string, search: ViewSearch): string {
    const query = new URLSearchParams(parseSearch(search)).toString();
    return query ? `${path}?${query}` : path;
}

/** Whether an address shows its page in this view. What happens to the next write does not matter for that. */
export function isView(href: string, path: string, search: ViewSearch): boolean {
    const [pathname, query] = href.split('?');
    const plain = (view: ViewSearch) => viewHref(path, { ...view, save: undefined });
    return pathname === path && plain(Object.fromEntries(new URLSearchParams(query))) === plain(search);
}
