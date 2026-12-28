import { Button } from '@weavdash/ui/button';
import type { ReactNode } from 'react';
import { CreateLink } from '../../../components/shell/create-link';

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
            <CreateLink workspaceId={workspaceId}>{children}</CreateLink>
        </Button>
    );
}
