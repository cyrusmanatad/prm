import type { Component } from 'vue';
import { ArrowRightLeft, Plus, Search } from '@lucide/vue';
import { isUnavailable, portalGroups, type PortalExperience, type PortalLink } from './portalNavigation';
import type { RecentPage } from './recentPages';

export interface Command {
    id: string;
    label: string;
    href: string;
    icon?: Component;
    note?: string;
}
export interface CommandGroup {
    label: string;
    commands: Command[];
    /** Shown only before anything is typed. */
    whileEmpty?: boolean;
    /** Made from the typed text, so it always matches. */
    fromQuery?: boolean;
}

/** The list pages whose own filter takes the typed text as `q`. */
const searches: Record<PortalExperience, { name: string; href: string }[]> = {
    partner: [{ name: 'leads', href: '/partner/leads' }],
    professional: [{ name: 'clients', href: '/professional/leads' }],
    brand: [
        { name: 'lead registrations', href: '/brand/lead-registrations' },
        { name: 'partners', href: '/brand' },
    ],
};
const creates: Record<PortalExperience, Command[]> = {
    partner: [{ id: 'new-lead', label: 'Add a lead', href: '/partner/leads?create=1', icon: Plus }],
    professional: [{ id: 'new-lead', label: 'Add a client', href: '/professional/leads?create=1', icon: Plus }],
    brand: [],
};

const wordsOf = (query: string) => query.split(/\s+/).filter(Boolean);

/** What the command dialog offers. It only leads to pages, which authorize themselves. */
export function portalCommands({
    experience,
    owner,
    canCreate,
    recent,
    query,
}: {
    experience: PortalExperience;
    owner: boolean;
    canCreate: boolean;
    recent: RecentPage[];
    query: string;
}): CommandGroup[] {
    const text = wordsOf(query).join(' ');
    return [
        {
            label: 'Recent',
            whileEmpty: true,
            commands: recent.map(({ key, href, label, note }) => ({ id: `recent-${key}`, href, label, note })),
        },
        {
            label: 'Go to',
            commands: portalGroups(experience, owner)
                .flatMap((group) => group.items)
                .filter((item): item is PortalLink => !isUnavailable(item))
                .map(({ label, icon, href }) => ({ id: href, label, icon, href })),
        },
        { label: 'Create', commands: canCreate ? creates[experience] : [] },
        {
            label: 'Workspace',
            commands: [{ id: 'workspaces', label: 'Switch workspace', href: '/workspaces', icon: ArrowRightLeft }],
        },
        {
            label: 'Search',
            fromQuery: true,
            commands: text
                ? searches[experience].map(({ name, href }) => ({
                      id: `search-${href}`,
                      label: `Search ${name} for “${text}”`,
                      href: `${href}?q=${encodeURIComponent(text)}`,
                      icon: Search,
                  }))
                : [],
        },
    ];
}

/** Every word of the query must be somewhere in the group, the name or the note. */
export function filterCommands(groups: CommandGroup[], query: string): CommandGroup[] {
    const words = wordsOf(query.toLowerCase());
    return groups
        .filter(({ whileEmpty }) => !whileEmpty || !words.length)
        .map((group) => ({
            ...group,
            commands: group.fromQuery
                ? group.commands
                : group.commands.filter(({ label, note = '' }) => {
                      const text = `${group.label} ${label} ${note}`.toLowerCase();
                      return words.every((word) => text.includes(word));
                  }),
        }))
        .filter(({ commands }) => commands.length);
}
