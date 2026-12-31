import { useQuery } from '@tanstack/react-query';
import { Button } from '@weavdash/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { useState, useSyncExternalStore } from 'react';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { accessQuery, latestCurrency } from '../api/queries';
import { wordsFor } from '../lib/words';
import { accessOf } from '../record/access';
import { DEFAULT_CURRENCY } from '../record/amount';
import type { Drafts } from '../record/drafts';
import { NewLeadForm } from '../record/new-lead-form';

/** What stands in the dialog that adds a lead. */
export function AddLead(props: {
    /** What was typed and not added, for the next time. */
    drafts: Drafts;
    /** False as soon as the dialog is closed or left, although it may still be drawn. */
    isOpen: () => boolean;
    /** Told when a save starts and ends. */
    onBusy: (isBusy: boolean) => void;
    /** Closes the dialog, which then leads to the new lead. */
    onAdded: () => void;
}) {
    const { api, queryClient } = useServices();
    const workspace = useWorkspace();
    const words = wordsFor(workspace);
    const { generation } = workspace.scope;
    const [first] = useState(generation);
    // Only an answer about leads says who may change them. Another role brings another query.
    const query = useQuery(accessQuery(api, workspace.scope, queryClient));
    const [known] = useState(() => latestCurrency(queryClient, workspace.scope));
    const [isTyped, setIsTyped] = useState(() => props.drafts.next().form !== null);

    const unclear = useSyncExternalStore(props.drafts.subscribe, props.drafts.unclear);
    const saving = useSyncExternalStore(props.drafts.subscribe, props.drafts.saving);

    // A form with something in it stays, so that it can be copied. It also shows what is not clear.
    if (query.data?.canWrite === false && !isTyped && !unclear.length) {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>You cannot add {words.many}</DialogTitle>
                    <DialogDescription>
                        You can look at {words.many}, but not change them. An owner or admin can give you another role.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="secondary">Close</Button>
                    </DialogClose>
                </DialogFooter>
            </>
        );
    }
    return (
        <NewLeadForm
            {...props}
            words={words}
            // Most leads of one person are in one currency, so that of the latest one is the best guess.
            currency={(query.isFetchedAfterMount ? query.data?.currency : undefined) ?? known ?? DEFAULT_CURRENCY}
            unclear={unclear}
            saving={saving}
            access={accessOf(query, query.data?.canWrite, { isFirst: first === generation })}
            onTyped={setIsTyped}
        />
    );
}
