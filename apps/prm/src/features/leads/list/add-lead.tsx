import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import type { ReactNode } from 'react';

export function AddLead({
    workspaceId,
    variant,
    children,
}: {
    workspaceId: string;
    variant?: 'secondary';
    children: ReactNode;
}) {
    return (
        <Button asChild variant={variant}>
            <Link to="/w/$workspaceId/leads/new" params={{ workspaceId }}>
                {children}
            </Link>
        </Button>
    );
}
