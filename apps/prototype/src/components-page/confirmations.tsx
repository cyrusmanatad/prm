import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Status } from '@weavdash/ui/status';
import { useState, type ComponentProps } from 'react';
import { Group, Section } from './section';
import { wait } from './wait';

type Question = Omit<ComponentProps<typeof ConfirmDialog>, 'open' | 'onOpenChange' | 'onCloseAutoFocus'>;

const END_ACCESS: Question = {
    title: 'End access for Jonas Weber?',
    description: 'He can no longer open Studio Mara, from now on and on every device. His 12 notes and his leads stay.',
    action: 'End access',
    reason: { label: 'Why', hint: 'Kept in the history of the workspace. Jonas does not see it.', required: true },
    onConfirm: wait,
};

const DELETE_INVOICE: Question = {
    title: 'Delete invoice 2027-014?',
    description: 'The invoice for Harbour Lane Coffee over €3,200.00 is deleted. This cannot be undone.',
    action: 'Delete invoice',
    onConfirm: () => wait().then(() => 'The invoice has a payment of €1,600.00. Remove the payment first.'),
};

const UNPUBLISH: Question = {
    title: 'Take the media kit offline?',
    description: 'The link you sent to 6 brands stops working at once. You can publish the kit again later.',
    action: 'Take offline',
    onConfirm: () => wait().then(() => Promise.reject(new Error('Invented: the connection was lost.'))),
};

export function Confirmations() {
    return (
        <Section
            id="confirmation"
            title="Confirmation"
            text="Only for what destroys a record or ends access. It names the record and what happens to it, and starts at Cancel. While the work runs it cannot be sent twice or closed."
        >
            <Group title="With a reason" note="Where the history must say why.">
                <Ask label="End access for Jonas" done="Access for Jonas Weber has ended" question={END_ACCESS} />
            </Group>
            <Group title="Refused" note="The answer of the server stays until you close it or try again.">
                <Ask label="Delete invoice 2027-014" question={DELETE_INVOICE} />
            </Group>
            <Group title="No answer" note="The result is not known, so there is no second try.">
                <Ask label="Take the kit offline" question={UNPUBLISH} />
            </Group>
        </Section>
    );
}

function Ask({ label, done, question }: { label: string; done?: string; question: Question }) {
    const [open, setOpen] = useState(false);
    const [finished, setFinished] = useState(false);
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
                variant="secondary"
                onClick={() => {
                    setFinished(false);
                    setOpen(true);
                }}
            >
                {label}
            </Button>
            <ConfirmDialog
                {...question}
                open={open}
                onOpenChange={setOpen}
                onConfirm={async (reason) => {
                    const refusal = await question.onConfirm(reason);
                    if (!refusal) setFinished(true);
                    return refusal;
                }}
            />
            {finished && !open && <p className="text-sm font-medium text-success">{done}</p>}
            <Status>{finished && !open ? done : ''}</Status>
        </div>
    );
}
