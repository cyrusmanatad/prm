import { Button } from '@weavdash/ui/button';
import { ConfirmDialog, type ConfirmResult } from '@weavdash/ui/confirm-dialog';
import { Field } from '@weavdash/ui/field';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Textarea } from '@weavdash/ui/textarea';
import { Mail, MessageCircle, NotebookPen, Phone, Reply } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { CONVERSATIONS, type ConversationKind } from '../shared/events';
import { RadioRow } from '../shared/radio-row';
import type { Outcome } from './types';

const KINDS = {
    note: { label: 'Note', Icon: NotebookPen, ask: 'What do you want to remember?' },
    call: { label: 'Call', Icon: Phone, ask: 'What did you talk about?' },
    email: { label: 'Email', Icon: Mail, ask: 'What did you write?' },
    chat: { label: 'Chat', Icon: MessageCircle, ask: 'What did you talk about?' },
    reply: { label: 'Reply received', Icon: Reply, ask: 'What did they answer?' },
};

export interface LogDraft {
    kind: ConversationKind;
    text: string;
}
/** What was typed and not logged, by lead. It is still there after a look at another page. */
const drafts = new Map<string, LogDraft>();
export const hasDraft = (id: string) => Boolean(drafts.get(id)?.text.trim());

/**
 * Logs what happened. An entry gets the time of now, and cannot be changed or deleted later, so the form says so
 * before it is used.
 */
export function LogForm({
    id,
    name,
    onLog,
    onLogged,
    onClose,
}: {
    id: string;
    name: string;
    onLog: (kind: ConversationKind, text: string) => Promise<Outcome>;
    onLogged: (kind: ConversationKind) => void;
    onClose: () => void;
}) {
    const field = useId();
    const [draft, setDraft] = useState<LogDraft>(() => drafts.get(id) ?? { kind: 'note', text: '' });
    const [error, setError] = useState('');
    const [problem, setProblem] = useState<{ kind: 'error' | 'conflict'; title: string; text: string }>();
    const [pending, setPending] = useState(false);
    const [asking, setAsking] = useState(false);
    const busy = useRef(false);
    const logged = useRef(false);
    const { kind, text } = draft;
    const change = (next: Partial<LogDraft>) => {
        const all = { ...draft, ...next };
        setDraft(all);
        drafts.set(id, all);
    };

    /** Resolves with a message if the entry was not saved. */
    async function log(): Promise<ConfirmResult> {
        setProblem(undefined);
        const outcome = await onLog(kind, text.trim());
        if (outcome.ok) {
            drafts.delete(id);
            logged.current = true;
            return;
        }
        if (outcome.problem === 'conflict') {
            setProblem({
                kind: 'conflict',
                title: 'Someone else changed this first',
                text: 'You see the latest version now. Your text is still here; log it again.',
            });
            return {
                message: 'Someone else changed this first. Check the latest version, then log the reply again.',
                final: true,
            };
        }
        const message = outcome.problem === 'refused' ? outcome.message : 'WeavDash did not answer.';
        setProblem({ kind: 'error', title: 'Not logged', text: `${message} Your text is still here; try again.` });
        return { message: `Not logged. ${message}` };
    }

    async function submit() {
        if (busy.current) return;
        if (!text.trim()) {
            setError('Write a few words first.');
            document.getElementById(field)?.focus();
            return;
        }
        if (kind === 'reply') {
            setAsking(true);
            return;
        }
        busy.current = true;
        setPending(true);
        await log();
        busy.current = false;
        setPending(false);
        if (logged.current) onLogged(kind);
    }

    return (
        <>
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit();
                }}
                className="flex flex-col gap-3"
            >
                {problem && !asking && (
                    <Notice kind={problem.kind} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                )}
                <RadioRow
                    legend="What happened"
                    quiet
                    value={kind}
                    options={CONVERSATIONS.map((value) => ({ value, ...KINDS[value] }))}
                    onChange={(value) => change({ kind: value })}
                />
                <Field
                    id={field}
                    label={KINDS[kind].ask}
                    error={error}
                    hint="It is logged with the time of now and stays in the history. It cannot be changed later."
                >
                    <Textarea
                        autoFocus
                        value={text}
                        maxLength={5000}
                        onChange={(event) => {
                            change({ text: event.target.value });
                            setError('');
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit();
                        }}
                    />
                </Field>
                <Status>{pending ? 'Saving…' : ''}</Status>
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" pending={pending}>
                        {kind === 'reply' ? 'Log reply' : `Log ${KINDS[kind].label.toLowerCase()}`}
                    </Button>
                    <Button
                        variant="ghost"
                        disabled={pending}
                        onClick={() => {
                            drafts.delete(id);
                            onClose();
                        }}
                    >
                        Cancel
                    </Button>
                </div>
            </form>
            <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={`Log a reply from ${name}?`}
                description="This clears the next action. Follow-up schedules and drafts for this relationship are cancelled for everyone in the workspace, and that cannot be undone. Other reminders stay."
                action="Log reply"
                onConfirm={log}
                onCloseAutoFocus={(event) => {
                    if (!logged.current) return;
                    event.preventDefault();
                    onLogged(kind);
                }}
            />
        </>
    );
}
