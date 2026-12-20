import type { Volume } from '../app/view';
import type { Outcome } from '../screens/leads/types';
import { contentOf, emptyKit, kitWords, linkState, starterLeft } from '../screens/media-kit/model';
import {
    DAILY_LIMIT,
    LINK_LIFE,
    type Kit,
    type KitDesk,
    type KitImage,
    type LeadLink,
    type Presence,
} from '../screens/media-kit/types';
import { holder, once } from './holder';
import { stamp } from './leads';
import type { Store } from './store';
import { clock } from './workspaces';

export const CLOSED = "This creator isn't taking new enquiries right now. Try again tomorrow.";
/** bootstrap/app.php: a lead link says this when the plan is full. It has no limit by day. */
export const PAUSED = 'This form is temporarily paused. Please contact the person who shared it.';
const DAY = 86_400_000;
const dayIn = (days: number, hour = 10) => {
    const at = new Date(clock.getTime() + days * DAY);
    return stamp(new Date(at.getFullYear(), at.getMonth(), at.getDate(), hour));
};

const PARTNER: Kit = {
    title: 'Mara Linde',
    bio: 'Slow films and photographs about the things people make by hand, and the rooms they make them in.\n\nI work from a small studio by the sea and travel for a good story. Every series is filmed in daylight, without a script, and comes with stills you can use in print.',
    website: 'https://maralinde.example',
    social_links: [
        { label: 'Video channel', url: 'https://video.example/maralinde' },
        { label: 'Newsletter', url: 'https://letters.example/maralinde' },
    ],
    template: 'spotlight',
    enquiries: true,
    sections: {
        audience: {
            visible: true,
            rows: [
                { platform: 'Video channel', followers: 48_200, avg_views: 21_500, engagement: 6.4 },
                { platform: 'Photo journal', followers: 31_700, avg_views: 12_900, engagement: 5.1 },
                { platform: 'Newsletter', followers: 6_400, avg_views: null, engagement: null },
            ],
            note: 'Most readers cook, mend or garden. Numbers from 1 December.',
        },
        portfolio: { visible: true },
        rates: {
            visible: true,
            mode: 'packages',
            currency: 'EUR',
            packages: [
                {
                    name: 'One story',
                    price_minor: '86000',
                    details: 'One short film and six photographs, filmed on one morning.',
                },
                {
                    name: 'A series',
                    price_minor: '245000',
                    details: 'Three films over three months, with a studio visit and usage rights for half a year.',
                },
                { name: 'Still life', price_minor: null, details: 'Photographs only, for a season or a launch.' },
            ],
        },
        partners: {
            visible: true,
            items: [
                { name: 'Quillon Outdoor', url: 'https://quillon-outdoor.example' },
                { name: 'Lumenfold Lamps', url: '' },
                { name: 'Saltmarrow Linen', url: '' },
                { name: 'Brindlecote Ceramics', url: 'https://brindlecote.example' },
            ],
        },
    },
    published: false,
    version: 6,
};
const PROFESSIONAL: Kit = {
    ...PARTNER,
    title: 'Linde Photo & Film',
    bio: 'Pictures and short films for places that people visit: hotels, theatres, gardens and shops.\n\nOne visit first, then filming without disturbing your guests. You get finished files for web and print, with captions.',
    website: 'https://lindefilm.example',
    social_links: [{ label: 'Film reel', url: 'https://video.example/lindefilm' }],
    template: 'minimal',
    sections: {
        audience: { visible: false, rows: [], note: '' },
        portfolio: { visible: true },
        rates: {
            visible: true,
            mode: 'packages',
            currency: 'EUR',
            packages: [
                { name: 'Half a day', price_minor: '62000', details: 'One place, ten finished photographs.' },
                {
                    name: 'A short film',
                    price_minor: '218000',
                    details: 'Two days of filming, one minute, and a version for phones.',
                },
            ],
        },
        partners: {
            visible: true,
            items: [
                { name: 'Ostler & Vane Architects', url: '' },
                { name: 'Northquill Books', url: 'https://northquill.example' },
                { name: 'Hazelrig Gardens', url: '' },
            ],
        },
    },
};

const image = (id: string, alt: string, caption: string): KitImage => ({
    id,
    alt,
    caption,
    source: id,
    version: 1,
    scan_state: 'clean',
});
const IMAGES = [
    image(
        'window',
        'A bowl and a jug on a table beside a window, in low morning light',
        'Morning light, for a maker of tableware',
    ),
    image('hills', 'Layered hills at dusk with a small tent in front', 'First night out, autumn series'),
    image('desk', 'A sheet of paper and a lamp on a wooden desk, seen from above', 'A letter by hand'),
    image('garden', 'A path through an arch into a walled garden', 'Behind the wall'),
    image('cup', 'A cup of coffee on a round table, seen from above', 'Before opening'),
];

const link = (id: string, label: string, days: number, leads: number, revoked = false): LeadLink => ({
    id,
    label,
    created_at: dayIn(days),
    expires_at: dayIn(days + LINK_LIFE),
    revoked_at: revoked ? dayIn(days + 5) : null,
    leads,
});

function startPresence(professional: boolean, volume: Volume): Presence {
    const kit = professional ? PROFESSIONAL : PARTNER;
    if (volume === 'empty') return { kit: null, images: [], links: [], views: 0, received: 0, today: 0 };
    const links = [
        link('link-1', 'Autumn fair, card at the stand', -12, 1),
        link('link-2', 'Profile text', -28, 0),
        link('link-3', 'Guest letter', -64, 2),
        link('link-4', '', -40, 0, true),
    ];
    if (volume === 'normal') return { kit, images: IMAGES, links, views: 0, received: 3, today: 0 };
    return {
        kit: { ...kit, published: true, version: 19 },
        images: IMAGES,
        links: [
            ...links,
            ...Array.from({ length: 13 }, (_, index) =>
                link(`link-${index + 5}`, `Fair ${13 - index}`, -2 - index * 6, index % 4, index % 5 === 4),
            ),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
        views: 1284,
        received: 31,
        today: 2,
    };
}

export interface KitStore extends KitDesk {
    get: () => Presence;
    subscribe: (listener: () => void) => () => void;
}

/** Plays App\Services\PublicPresence, MediaKitImages and KitEnquiries. */
export function createMediaKit(store: Store, professional: boolean, volume: Volume, { scan = 1200 } = {}): KitStore {
    const { write, newId, now, addLead, isFull } = store.kernel;
    const state = holder(startPresence(professional, volume));
    const words = kitWords(professional);
    const done: Outcome = { ok: true, value: undefined };
    const stale = { ok: false, problem: 'conflict' } as const;
    const refused = (message: string) => ({ ok: false, problem: 'refused', message }) as const;
    const changeImages = (change: (images: KitImage[]) => KitImage[]) =>
        state.set({ images: change(state.get().images) });
    const onImage = (id: string, version: number, work: () => void) =>
        write(
            () => {
                if (state.get().images.find((row) => row.id === id)?.version !== version) return stale;
                work();
                return done;
            },
            () =>
                changeImages((images) =>
                    images.map((row) =>
                        row.id === id ? { ...row, caption: 'Changed by someone else', version: row.version + 1 } : row,
                    ),
                ),
        );

    return {
        get: state.get,
        subscribe: state.subscribe,
        view: () => state.set({ views: state.get().views + 1 }),
        save: (version, content, published) =>
            write(
                () => {
                    if ((state.get().kit?.version ?? 0) !== version) return stale;
                    const left = published ? starterLeft(content, words) : [];
                    if (left.length) return refused(`Replace the starter text before publishing: ${left.join(', ')}.`);
                    state.set({ kit: { ...content, published, version: version + 1 } });
                    return done;
                },
                // Someone else in the workspace saved first. It stays published or not, as it was.
                () => {
                    const kit = state.get().kit ?? {
                        ...emptyKit('Saved by someone else'),
                        published: false,
                        version: 0,
                    };
                    const website = 'https://example.com/changed-by-someone-else';
                    state.set({
                        kit: { ...contentOf(kit), published: kit.published, website, version: kit.version + 1 },
                    });
                },
            ),
        addImage: (input) =>
            write(
                () => {
                    const id = newId('picture');
                    changeImages((images) => [...images, { ...input, id, version: 1, scan_state: 'pending' }]);
                    setTimeout(
                        () =>
                            changeImages((images) =>
                                images.map((row) => (row.id === id ? { ...row, scan_state: 'clean' } : row)),
                            ),
                        scan,
                    );
                    return done;
                },
                () => undefined,
            ),
        updateImage: (id, version, input) =>
            onImage(id, version, () =>
                changeImages((images) =>
                    images.map((row) => (row.id === id ? { ...row, ...input, version: version + 1 } : row)),
                ),
            ),
        moveImage: (id, version, by) =>
            onImage(id, version, () =>
                changeImages((images) => {
                    const at = images.findIndex((row) => row.id === id);
                    const rest = images.filter((row) => row.id !== id);
                    const row = { ...images[at]!, version: version + 1 };
                    return [...rest.slice(0, at + by), row, ...rest.slice(at + by)];
                }),
            ),
        removeImage: (id, version) =>
            onImage(id, version, () => changeImages((images) => images.filter((row) => row.id !== id))),
        createLink: (label) =>
            write(
                () => {
                    const id = newId('lead-link');
                    const row = {
                        id,
                        label,
                        created_at: now(),
                        expires_at: dayIn(LINK_LIFE, 9),
                        revoked_at: null,
                        leads: 0,
                    };
                    state.set({ links: [row, ...state.get().links] });
                    return { ok: true, value: id };
                },
                () => undefined,
            ),
        revokeLink: (id) =>
            write(
                () => {
                    const row = state.get().links.find((item) => item.id === id);
                    if (!row || row.revoked_at) return stale;
                    state.set({
                        links: state
                            .get()
                            .links.map((item) => (item.id === id ? { ...item, revoked_at: now() } : item)),
                    });
                    return done;
                },
                // It needs no version. Whoever is first has revoked it.
                () => undefined,
            ),
        enquire: ({ brand_name, contact_name, email, message }, through) =>
            write(
                () => {
                    const { kit, links, today, received } = state.get();
                    const used = links.find(({ id }) => id === through);
                    if (through) {
                        if (!used || linkState(used, clock) !== 'active') return stale;
                    } else if (!kit?.published || !kit.enquiries) return stale;
                    if (through && isFull()) return refused(PAUSED);
                    if (isFull() || (!through && today >= DAILY_LIMIT)) return refused(CLOSED);
                    const origin = `Sent from the enquiry form on your ${words.one}.`;
                    const id = addLead({
                        brand_name,
                        contact_name,
                        contact_email: email,
                        notes: through ? '' : [origin, message].filter(Boolean).join('\n\n'),
                        value_minor: '0',
                        // The database fills this in. An enquiry names no currency.
                        currency: 'PHP',
                        next_action_due: null,
                    });
                    state.set({
                        received: received + 1,
                        today: through ? today : today + 1,
                        links: links.map((row) => (row.id === through ? { ...row, leads: row.leads + 1 } : row)),
                    });
                    return { ok: true, value: id };
                },
                () => undefined,
            ),
    };
}

const kinds = new WeakMap<Store, [professional: boolean, volume: Volume]>();
const made = once((store: Store) => createMediaKit(store, ...(kinds.get(store) ?? [false, 'normal'])));
/** The public page and the lead links of one workspace, beside its leads. */
export function mediaKitOf(store: Store, professional: boolean, volume: Volume): KitStore {
    kinds.set(store, [professional, volume]);
    return made(store);
}
