import { useQuery } from '@tanstack/react-query';
import { PageState } from '@weavdash/ui/page-state';
import { Button } from '@weavdash/ui/button';
import { useState } from 'react';
import { workspaceQuery } from '../../../lib/http/queries';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { leadKeys } from '../api/queries';
import { leadList } from '../api/schemas.ts';
import { wordsFor } from '../lib/words';
import { accessOf } from '../record/access';
import { NewLeadForm } from '../record/new-lead-form';
import { BackToList, ToList, Waiting } from '../record/states';

export function NewLead() {
    const { api } = useServices();
    const workspace = useWorkspace();
    const words = wordsFor(workspace);
    // Only an answer about leads says who may change them.
    const query = useQuery({
        ...workspaceQuery(api, workspace.scope, [...leadKeys.all, 'access'], { path: '/pipeline', schema: leadList }),
        select: ({ canWrite }) => canWrite,
        // Another role brings another query. Laravel checks the role at every save.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
    const title = `Add a ${words.one}`;

    // A form that was opened stays: only the role can have changed.
    const [isOpen, setIsOpen] = useState(false);
    if (query.data && !isOpen) setIsOpen(true);

    if (query.data === undefined && !isOpen)
        return <Waiting query={query} label="Opening the form" title="The form could not be opened" />;
    if (!query.data && !isOpen) {
        return (
            <PageState
                kind="paused"
                heading="h1"
                title={`You cannot add ${words.many}`}
                actions={
                    <Button asChild variant="secondary">
                        <ToList>All {words.many}</ToList>
                    </Button>
                }
            >
                <p>You can look at {words.many}, but not change them. An owner or admin can give you another role.</p>
            </PageState>
        );
    }
    return (
        <>
            <header className="mb-6">
                <BackToList />
                <h1 tabIndex={-1} className="outline-none md:text-2xl">
                    {title}
                </h1>
                <p className="mt-1 text-foreground-soft">A name is enough.</p>
            </header>
            <NewLeadForm words={words} access={accessOf(query, query.data)} />
        </>
    );
}
