import {
    BookUser,
    BriefcaseBusiness,
    CalendarClock,
    ClipboardList,
    FileCheck,
    FileText,
    Gift,
    Handshake,
    House,
    IdCard,
    Megaphone,
    Settings,
    SquareKanban,
    UserPlus,
    Users,
    Wallet,
    type LucideIcon,
} from 'lucide-react';
import type { Experience, Role } from './view';

export interface Area {
    /** The part of the address after the experience. */
    id: string;
    label: string;
    icon: LucideIcon;
    /** What the screen will hold. Shown while it has no design. */
    holds: string;
    ownerOnly?: boolean;
    /** Lists of their own under the destination, each with its own page. The first one is where the destination leads. */
    parts?: AreaPart[];
}

export interface AreaPart {
    id: string;
    label: string;
    /** In the address: `?part=`. The first part has none. */
    part?: string;
    /** The records of this part, by the start of their id. */
    prefix?: string;
}

export interface CreateAction {
    id: string;
    label: string;
    icon: LucideIcon;
    area: string;
}

const HOME: Area = { id: 'home', label: 'Home', icon: House, holds: '' };
const MONEY: Area = {
    id: 'money',
    label: 'Money',
    icon: Wallet,
    ownerOnly: true,
    parts: [
        { id: 'invoices', label: 'Invoices' },
        { id: 'payments', label: 'Payments', part: 'payments', prefix: 'pay-' },
    ],
    holds: 'Private invoice drafts and the payments you record by hand. Only the owner of the workspace opens it.',
};
export const SETTINGS: Area = {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    holds: 'Your account and its security, this workspace, the plan, privacy and support access.',
};

/** Design D2, in its order. Professional keeps its own words and never sees campaigns, rewards or setup. */
const AREAS: Record<Experience, Area[]> = {
    partner: [
        HOME,
        {
            id: 'leads',
            label: 'Leads',
            icon: SquareKanban,
            holds: 'Every brand you are talking to, on a board or in a table, with its stage, value and next action.',
        },
        {
            id: 'contacts',
            label: 'Contacts',
            icon: BookUser,
            holds: 'The people behind your leads: how to reach them and which leads they belong to.',
        },
        {
            id: 'follow-ups',
            label: 'Follow-ups',
            icon: CalendarClock,
            holds: 'What is due, the drafts waiting for your approval, schedules and message templates.',
        },
        {
            id: 'onboarding',
            label: 'Onboarding',
            icon: ClipboardList,
            holds: 'The forms you send to a new brand, and the answers you check and accept.',
        },
        {
            id: 'brands',
            label: 'Brands',
            icon: Handshake,
            holds: 'Brands you are connected to: leads you share with them, campaigns, rewards and setup.',
        },
        {
            id: 'media-kit',
            label: 'Media kit',
            icon: IdCard,
            holds: 'The public page about your work, your lead links and the enquiries they bring in.',
        },
        MONEY,
    ],
    brand: [
        HOME,
        {
            id: 'partners',
            label: 'Partners',
            icon: Users,
            holds: 'The creators who work with you. Each one has leads, campaigns, rewards and setup in one record.',
        },
        {
            id: 'leads',
            label: 'Leads',
            icon: SquareKanban,
            holds: 'Leads that your partners chose to register with you, with the stage each one shares.',
        },
        {
            id: 'campaigns',
            label: 'Campaigns',
            icon: Megaphone,
            holds: 'Briefs you write and share with one partner, with the leads linked to them.',
        },
        {
            id: 'rewards',
            label: 'Rewards',
            icon: Gift,
            holds: 'Offers to your partners and the claims you approve, reject or record as delivered.',
        },
        {
            id: 'setup-reviews',
            label: 'Setup reviews',
            icon: FileCheck,
            holds: 'Signed contracts to check and payout changes to confirm.',
        },
    ],
    professional: [
        HOME,
        {
            id: 'clients',
            label: 'Clients',
            icon: SquareKanban,
            holds: 'Every client you are talking to, on a board or in a table, with its stage, value and next action.',
        },
        {
            id: 'contacts',
            label: 'Contacts',
            icon: BookUser,
            holds: 'The people behind your client work: how to reach them and which clients they belong to.',
        },
        {
            id: 'follow-ups',
            label: 'Follow-ups',
            icon: CalendarClock,
            holds: 'What is due, the drafts waiting for your approval, schedules and message templates.',
        },
        {
            id: 'onboarding',
            label: 'Onboarding',
            icon: ClipboardList,
            holds: 'The intake forms you send to a new client, and the answers you check and accept.',
        },
        {
            id: 'brands',
            label: 'Brands',
            icon: Handshake,
            holds: 'Brands you are connected to and the clients you chose to share with them.',
        },
        {
            id: 'portfolio',
            label: 'Portfolio',
            icon: BriefcaseBusiness,
            holds: 'The public page about your work, your lead links and the enquiries they bring in.',
        },
        MONEY,
    ],
};

const PHONE_TABS: Record<Experience, string[]> = {
    partner: ['home', 'leads', 'contacts', 'follow-ups'],
    brand: ['home', 'partners', 'leads', 'rewards'],
    professional: ['home', 'clients', 'contacts', 'follow-ups'],
};

/** The destinations a role is offered. Hiding one protects nothing: Laravel decides on every request. */
export const areasFor = (experience: Experience, role: Role) =>
    AREAS[experience].filter((area) => !area.ownerOnly || role === 'owner');

export const phoneTabs = (experience: Experience) => PHONE_TABS[experience];

export function findArea(experience: Experience, id: string): Area | undefined {
    return [...AREAS[experience], SETTINGS].find((area) => area.id === id);
}

/** The part of an area that a list or a record belongs to. */
export function partOf(area: Area, record: string | undefined, part: string | undefined): AreaPart | undefined {
    const parts = area.parts;
    if (!parts) return undefined;
    const found = record
        ? parts.find(({ prefix }) => prefix && record.startsWith(prefix))
        : parts.find((candidate) => candidate.part === part);
    return found ?? parts[0];
}

/** A Brand workspace is managed by its owner and admins; a creator workspace by everyone except viewers. */
export const canWrite = (experience: Experience, role: Role) =>
    experience === 'brand' ? role === 'owner' || role === 'admin' : role !== 'viewer';

export function createActions(experience: Experience, role: Role): CreateAction[] {
    if (!canWrite(experience, role)) return [];
    if (experience === 'brand') {
        return [
            { id: 'invite', label: 'Invite a partner', icon: UserPlus, area: 'partners' },
            { id: 'campaign', label: 'Write a campaign brief', icon: Megaphone, area: 'campaigns' },
            { id: 'reward', label: 'Offer a reward', icon: Gift, area: 'rewards' },
        ];
    }
    const professional = experience === 'professional';
    return [
        {
            id: 'lead',
            label: professional ? 'Add a client' : 'Add a lead',
            icon: SquareKanban,
            area: professional ? 'clients' : 'leads',
        },
        { id: 'contact', label: 'Add a contact', icon: BookUser, area: 'contacts' },
        { id: 'follow-up', label: 'Write a follow-up', icon: CalendarClock, area: 'follow-ups' },
        { id: 'onboarding', label: 'Start onboarding', icon: ClipboardList, area: 'onboarding' },
        ...(role === 'owner'
            ? [{ id: 'invoice', label: 'Draft an invoice', icon: FileText, area: 'money' } satisfies CreateAction]
            : []),
    ];
}
