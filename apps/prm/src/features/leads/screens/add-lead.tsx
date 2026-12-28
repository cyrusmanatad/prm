import { useQuery } from '@tanstack/react-query';
import { Button } from '@weavdash/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { useState, type RefObject } from 'react';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { accessQuery } from '../api/queries';
import { wordsFor } from '../lib/words';
import { accessOf } from '../record/access';
import { NewLeadForm, type DraftBox } from '../record/new-lead-form';

/** What stands in the dialog that adds a lead. */
export function AddLead(props: {
    /** What was typed and not added, for the next time. */
    draft: DraftBox;
    /** True while a save runs. */
    busyRef: RefObject<boolean>;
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
    const [isTyped, setIsTyped] = useState(() => props.draft.get() !== null);

    // A form with something in it stays, so that it can be copied.
    if (query.data === false && !isTyped) {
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
            access={accessOf(query, query.data, { isFirst: first === generation })}
            onTyped={setIsTyped}
        />
    );
}
