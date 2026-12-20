import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { useRef, useState } from 'react';
import { showMessage } from '../../app/messages';
import { notDone } from '../../app/use-areas';
import type { Outcome } from '../leads/types';
import { money } from '../shared/format';
import { TextLink } from '../shared/text-link';
import type { Allocation } from './types';

export interface Match extends Allocation {
    payment: string;
    currency: string;
    /** The other side of the match, with the way to it. */
    text: string;
    note?: string;
    href: string;
}

/** What a payment and a draft have to do with each other. An undone match stays, with its reason. */
export function Matches({
    matches,
    empty,
    canWrite,
    onUndo,
}: {
    matches: Match[];
    empty: string;
    canWrite: boolean;
    onUndo: (match: Match, reason: string) => Promise<Outcome>;
}) {
    const [undoing, setUndoing] = useState<Match | null>(null);
    const undone = useRef(false);
    if (!matches.length) return <p className="text-foreground-muted">{empty}</p>;
    return (
        <>
            <ul>
                {matches.map((match) => (
                    <li
                        key={match.id}
                        className="flex flex-wrap items-center gap-x-4 border-t border-border-subtle py-1.5 first:border-t-0"
                    >
                        <div className="min-w-0 flex-1 basis-48 wrap-anywhere">
                            <TextLink href={match.href}>{match.text}</TextLink>
                            {match.note && <span className="block text-sm text-foreground-muted">{match.note}</span>}
                            {match.reversal_reason !== null && (
                                <span className="block text-sm text-foreground-muted">
                                    Undone: {match.reversal_reason}
                                </span>
                            )}
                        </div>
                        <p
                            className={
                                match.reversal_reason === null
                                    ? 'font-semibold tabular-nums'
                                    : 'text-foreground-muted tabular-nums line-through'
                            }
                        >
                            {money(match)}
                        </p>
                        {canWrite && match.reversal_reason === null && (
                            <Button
                                variant="ghost"
                                aria-label={`Undo the match of ${money(match)} with ${match.text}`}
                                onClick={() => setUndoing(match)}
                            >
                                Undo
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
            <ConfirmDialog
                open={undoing !== null}
                onOpenChange={(open) => !open && setUndoing(null)}
                title={`Undo the match of ${undoing ? money(undoing) : ''}?`}
                description={`The draft for ${undoing?.recipient_name ?? ''} then shows this amount as still to come, and the payment as not matched. The match and your reason stay in the history.`}
                action="Undo the match"
                reason={{ label: 'Reason', hint: 'For your own records.', required: true }}
                onConfirm={async ({ reason }) => {
                    if (reason.length > 240) return { reasonError: 'Use 240 characters or fewer.' };
                    const outcome = await onUndo(undoing!, reason);
                    if (!outcome.ok) return notDone('The match was not undone.', outcome);
                    undone.current = true;
                    showMessage({ kind: 'done', title: `The match of ${money(undoing!)} is undone.` });
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    if (!undone.current) return;
                    undone.current = false;
                    event.preventDefault();
                    document.querySelector<HTMLElement>('#main h1')?.focus();
                }}
            />
        </>
    );
}
