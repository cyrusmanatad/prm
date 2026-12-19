import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Status } from '@weavdash/ui/status';
import { useState, type ComponentProps } from 'react';
import { Group, Section } from './section';
import { wait } from './wait';

type Question = Omit<ComponentProps<typeof ConfirmDialog>, 'open' | 'onOpenChange' | 'onCloseAutoFocus'>;

const END_ACCESS: Question = {
    title: 'End access for Jonas Weber?',
    description: 'Jonas loses access to Studio Mara now, on every device. The 12 notes and the leads stay.',
    action: 'End access',
    reason: { label: 'Why', hint: 'Kept in the history of the workspace. Jonas does not see it.', required: true },
    onConfirm: async ({ reason }) => {
        await wait();
        return reason.length < 10 ? { reasonError: 'Write at least 10 characters.' } : undefined;
    },
};

const DELETE_INVOICE: Question = {
    title: 'Delete invoice 2027-014?',
    description: 'The invoice for Harbour Lane Coffee over €3,200.00 is deleted. This cannot be undone.',
    action: 'Delete invoice',
    onConfirm: () =>
        wait().then(() => ({ message: 'The invoice has a payment of €1,600.00. Remove the payment first.' })),
};

const WITHDRAW: Question = {
    title: 'Withdraw the offer to Harbour Lane Coffee?',
    description: 'The offer of €3,200.00 is deleted on both sides. This cannot be undone.',
    action: 'Withdraw offer',
    onConfirm: () =>
        wait().then(() => ({
            message: 'Harbour Lane Coffee accepted the offer a minute ago. Close this and read the latest version.',
            final: true,
        })),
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
            text="For what destroys a record, ends access or takes shared content offline. It names the record and what happens to it, and starts at Cancel. While the work runs it cannot be sent twice or closed."
        >
            <Group title="With a reason" note="Where the history must say why.">
                <Ask label="End access for Jonas" done="Access for Jonas Weber has ended" question={END_ACCESS} />
            </Group>
            <Group title="Refused" note="The answer of the server stays until you close it or try again.">
                <Ask label="Delete invoice 2027-014" question={DELETE_INVOICE} />
            </Group>
            <Group title="Out of date" note="The record has changed, so a second try cannot help.">
                <Ask label="Withdraw the offer" question={WITHDRAW} />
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
                onConfirm={async (answer) => {
                    const result = await question.onConfirm(answer);
                    if (!result) setFinished(true);
                    return result;
                }}
            />
            {finished && !open && <p className="text-sm font-medium text-success">{done}</p>}
            <Status>{finished && !open ? done : ''}</Status>
        </div>
    );
}
