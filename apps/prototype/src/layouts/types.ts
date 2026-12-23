import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ComponentType } from 'react';

/** A link of the host app. The shell knows no router. */
export type LinkComponent = ComponentType<ComponentProps<'a'> & { href: string }>;

export interface ShellItem {
    id: string;
    label: string;
    href: string;
    icon: LucideIcon;
    /** Lists of their own under this destination. Its own link leads to the first one. */
    parts?: { id: string; label: string; href: string }[];
}

export interface ShellWorkspace {
    id: string;
    name: string;
    /** Partner, Brand or Professional. */
    kind: string;
    href: string;
}

export interface ShellPage {
    title: string;
    /** The destination this page belongs to, when it is not the destination itself. */
    parent?: { label: string; href: string };
}

export interface ShellData {
    workspace: ShellWorkspace;
    workspaces: ShellWorkspace[];
    destinations: ShellItem[];
    /** The four destinations of the bottom bar, by id. The sheet holds the rest. */
    tabs: string[];
    settings: ShellItem;
    /** The id of the destination that holds the current page. */
    current: string;
    /** The id of the part of that destination that holds the current page, if it has parts. */
    currentPart?: string;
    page: ShellPage;
    create: ShellItem[];
    account: { name: string; email: string };
    signOutHref: string;
    /** Finds records by name for the command menu. Without it the menu finds only pages and actions. */
    find?: { label: string; search: (query: string) => { id: string; label: string; href: string; note?: string }[] };
    /** Pages and records visited lately, newest first, without the one that is open. The menu offers them first. */
    recent?: { id: string; label: string; href: string; note?: string; icon?: LucideIcon }[];
    /** Other kinds of records that the menu finds, each under its own name. */
    alsoFinds?: NonNullable<ShellData['find']>[];
}
