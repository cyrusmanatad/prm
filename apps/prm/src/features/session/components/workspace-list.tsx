import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { kindOf } from '../../../lib/session/kind';
import type { SignedIn } from '../../../lib/session/session';

const ROLES = { owner: 'Owner', admin: 'Admin', manager: 'Manager', member: 'Member', viewer: 'Viewer' };

export function WorkspaceList({ workspaces }: { workspaces: SignedIn['workspaces'] }) {
    return (
        <ul className="rounded-lg border border-border bg-surface">
            {workspaces.map((workspace) => (
                <li key={workspace.id} className="border-t border-border-subtle first:border-t-0">
                    <Link
                        to="/w/$workspaceId"
                        params={{ workspaceId: workspace.id }}
                        className="group flex min-h-16 items-center gap-4 px-5 py-3 -outline-offset-2 transition-colors hover:bg-primary-wash"
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold wrap-anywhere group-hover:text-primary">
                                {workspace.name}
                            </span>
                            <span className="block text-sm text-foreground-muted">
                                {kindOf(workspace)}, {ROLES[workspace.role]}
                            </span>
                        </span>
                        <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
