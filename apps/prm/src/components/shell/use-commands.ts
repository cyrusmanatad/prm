import { useNavigate } from '@tanstack/react-router';
import { kindOf } from '../../lib/session/kind';
import type { CommandGroup } from './command-menu';
import { startCreating } from './creating';
import { recentVisits } from './recent';
import type { ShellData } from './types';

/** What the command menu offers: recent pages, destinations, what can be added, and the other workspaces. */
export function useCommands({ workspace, workspaces, destinations, create }: ShellData, here: string): CommandGroup[] {
    const navigate = useNavigate();
    const params = { workspaceId: workspace.id };
    return [
        {
            label: 'Recent',
            whileEmpty: true,
            commands: recentVisits(workspace.id, here).map(({ path, href, label, note }) => ({
                id: `recent-${path}`,
                label,
                note,
                run: () => void navigate({ href }),
            })),
        },
        {
            label: 'Go to',
            commands: destinations.map(({ id, label, icon, to }) => ({
                id,
                label,
                icon,
                run: () => void navigate({ to, params }),
            })),
        },
        {
            label: 'Create',
            commands: create.map(({ id, label, icon }) => ({
                id: `new-${id}`,
                label,
                icon,
                run: startCreating,
                opensLayer: true,
            })),
        },
        {
            label: 'Switch workspace',
            commands: workspaces
                .filter(({ id }) => id !== workspace.id)
                .map((other) => ({
                    id: `workspace-${other.id}`,
                    label: other.name,
                    note: kindOf(other),
                    run: () => void navigate({ to: '/w/$workspaceId', params: { workspaceId: other.id } }),
                })),
        },
    ].filter(({ commands }) => commands.length);
}
