import { Link } from '@tanstack/react-router';
import { SquareKanban, TableProperties } from 'lucide-react';
import { viewOf, type LeadSearch } from '../lib/search';

const VIEWS = [
    { view: 'board', label: 'Board', Icon: SquareKanban },
    { view: 'table', label: 'Table', Icon: TableProperties },
] as const;

/** Two addresses of the same list, so they are links. */
export function ViewSwitch({ workspaceId, search }: { workspaceId: string; search: LeadSearch }) {
    return (
        <nav aria-label="View" className="flex rounded-md border border-border-control bg-surface">
            {VIEWS.map(({ view, label, Icon }) => (
                <Link
                    key={view}
                    to="/w/$workspaceId/leads"
                    params={{ workspaceId }}
                    // The default stays out of the address.
                    search={{ ...search, view: view === 'board' ? undefined : view }}
                    resetScroll={false}
                    // The router would take one as a part of the other.
                    activeOptions={{ exact: true, includeSearch: true }}
                    aria-current={view === viewOf(search) ? 'page' : undefined}
                    className="flex min-h-[calc(var(--wd-control)-2px)] items-center gap-2 rounded-md px-3 text-sm font-semibold text-foreground-soft transition-colors hover:text-primary aria-[current]:bg-primary-soft aria-[current]:text-primary forced-colors:aria-[current]:underline"
                >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                </Link>
            ))}
        </nav>
    );
}
