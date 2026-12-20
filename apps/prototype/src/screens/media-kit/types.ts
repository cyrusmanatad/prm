import type { Outcome } from '../leads/types';

/*
 * What current endpoints return: App\Services\PublicPresence, MediaKitImages and KitEnquiries (GET /media-kit).
 *
 * Gaps to close before production:
 * - There is one version of a kit. While it is published, a save changes the public page at once: a draft of the next
 *   version cannot be kept.
 * - An enquiry becomes a private lead at once. There is no list of enquiries, no step to accept one, and nothing but the
 *   first line of the private notes that says where the lead came from. A lead link leaves no such line.
 * - GET /pipeline cannot filter by where a lead came from, so the kit can only say how many came in.
 * - An enquiry stores no currency. The lead gets PHP.
 * - An enquiry of the kit and a lead link meet a full plan with two different answers: "isn't taking new enquiries" and
 *   "temporarily paused" (KitEnquiries, bootstrap/app.php).
 * - Laravel also refuses starter sentences of five or more words that only lost their brackets
 *   (MediaKitTemplates::starterPhrases). The prototype has its own starter text and looks only for the brackets.
 * - The introduction is rich text in the product (bold, lists, a small heading, links). The prototype has paragraphs.
 */

export type Template = 'classic' | 'spotlight' | 'minimal';
export type SectionKey = 'audience' | 'portfolio' | 'rates' | 'partners';

export interface AudienceRow {
    platform: string;
    followers: number | null;
    avg_views: number | null;
    /** In percent. */
    engagement: number | null;
}
export interface Package {
    name: string;
    price_minor: string | null;
    details: string;
}

/** What the public page shows. */
export interface KitContent {
    title: string;
    bio: string;
    website: string;
    social_links: { label: string; url: string }[];
    template: Template;
    enquiries: boolean;
    sections: {
        audience: { visible: boolean; rows: AudienceRow[]; note: string };
        portfolio: { visible: boolean };
        rates: { visible: boolean; mode: 'packages' | 'on_request'; currency: string; packages: Package[] };
        partners: { visible: boolean; items: { name: string; url: string }[] };
    };
}

export interface Kit extends KitContent {
    published: boolean;
    /** 0 while nothing has been saved. */
    version: number;
}

export interface KitImage {
    id: string;
    alt: string;
    caption: string;
    /** One of the drawn scenes of the prototype, or a picture from this device as a `data:` address. */
    source: string;
    version: number;
    scan_state: 'pending' | 'clean';
}

export interface LeadLink {
    id: string;
    label: string;
    created_at: string;
    expires_at: string;
    revoked_at: string | null;
    /** How many leads came in through it. */
    leads: number;
}

export interface Presence {
    kit: Kit | null;
    images: KitImage[];
    links: LeadLink[];
    views: number;
    /** Leads that came in through the form of the page and through the links. */
    received: number;
    /** Enquiries in the last 24 hours. At 20 the form pauses. */
    today: number;
}

export interface Enquiry {
    brand_name: string;
    contact_name: string;
    email: string;
    /** Only the form of the page asks for one. */
    message: string;
}

export interface KitDesk {
    save: (version: number, content: KitContent, published: boolean) => Promise<Outcome>;
    addImage: (input: Pick<KitImage, 'alt' | 'caption' | 'source'>) => Promise<Outcome>;
    updateImage: (id: string, version: number, input: Pick<KitImage, 'alt' | 'caption'>) => Promise<Outcome>;
    /** One place to the front or to the back. */
    moveImage: (id: string, version: number, by: -1 | 1) => Promise<Outcome>;
    removeImage: (id: string, version: number) => Promise<Outcome>;
    createLink: (label: string) => Promise<Outcome<string>>;
    revokeLink: (id: string) => Promise<Outcome>;
    /** From outside. `link` is the lead link that was used; without it the form of the page was. */
    enquire: (input: Enquiry, link?: string) => Promise<Outcome<string>>;
    view: () => void;
}

export const IMAGE_LIMIT = 12;
export const IMAGE_SIZE = 5 * 1024 * 1024;
export const LINK_LIFE = 30;
export const DAILY_LIMIT = 20;
export const LINK_PAGE = 10;
