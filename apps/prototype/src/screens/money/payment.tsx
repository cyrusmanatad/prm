import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Link2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { showMessage } from '../../app/messages';
import { notDone } from '../../app/use-areas';
import type { Outcome } from '../leads/types';
import { money } from '../shared/format';
import { Facts, Panel } from '../shared/panel';
import { TextLink } from '../shared/text-link';
import { Matches, type Match } from './matches';
import { leftOf, paymentState, receivedOn } from './model';
import type { Payment } from './types';

/** One payment that was typed in: where it came from, and what it was for. */
export function PaymentRecord({
    payment,
    matches,
    drafts,
    corrects,
    correctedBy,
    now,
    canWrite,
    onMatch,
    onUndo,
    onVoid,
    onCorrect,
}: {
    payment: Payment;
    matches: Match[];
    /** How many open drafts in the same currency it could be matched to. */
    drafts: number;
    corrects?: { text: string; href: string };
    correctedBy?: { text: string; href: string };
    now: Date;
    canWrite: boolean;
    onMatch: () => void;
    onUndo: (match: Match, reason: string) => Promise<Outcome>;
    onVoid: () => Promise<Outcome>;
    onCorrect: () => void;
}) {
    const [voiding, setVoiding] = useState(false);
    const voided = useRef(false);
    const state = paymentState(payment);
    const left = leftOf(payment);
    const recorded = payment.status === 'recorded';
    const matched = payment.allocated_minor !== '0';
    return (
        <>
            <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                    <h1 tabIndex={-1} className="tabular-nums outline-none">
                        {money(payment)}
                    </h1>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground-soft">
                        <Badge variant={state.variant}>{state.label}</Badge>
                        Received {receivedOn(payment, now)}
                    </p>
                </div>
                {canWrite && (
                    <div className="flex flex-wrap items-center gap-2">
                        {recorded && left !== '0' && drafts > 0 && (
                            <Button data-match="" onClick={onMatch}>
                                <Link2 aria-hidden="true" />
                                Match to a draft
                            </Button>
                        )}
                        {recorded && !matched && (
                            <Button variant="secondary" onClick={() => setVoiding(true)}>
                                Void
                            </Button>
                        )}
                        {!recorded && !correctedBy && (
                            <Button data-record="" onClick={onCorrect}>
                                Record the right payment
                            </Button>
                        )}
                    </div>
                )}
            </header>
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <Panel title="Where it came from">
                    <Facts
                        rows={[
                            { label: 'Reference', value: payment.evidence_reference },
                            ...(corrects
                                ? [
                                      {
                                          label: 'Corrects',
                                          value: <TextLink href={corrects.href}>{corrects.text}</TextLink>,
                                      },
                                  ]
                                : []),
                            ...(correctedBy
                                ? [
                                      {
                                          label: 'Corrected by',
                                          value: <TextLink href={correctedBy.href}>{correctedBy.text}</TextLink>,
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </Panel>
                <Panel
                    title="What it was for"
                    aside={
                        recorded &&
                        left !== '0' && (
                            <p className="text-sm tabular-nums">
                                {money({ currency: payment.currency, amount_minor: left })} not matched
                            </p>
                        )
                    }
                >
                    <Matches
                        matches={matches}
                        empty={
                            !recorded
                                ? 'It was voided, so it belongs to no draft.'
                                : drafts
                                  ? 'It is not matched to a draft yet.'
                                  : `It is not matched, and no open draft is in ${payment.currency}.`
                        }
                        canWrite={canWrite && recorded}
                        onUndo={onUndo}
                    />
                    {recorded && matched && canWrite && (
                        <p className="mt-3 text-sm text-foreground-muted">
                            While it is matched, it cannot be voided. Undo the match first.
                        </p>
                    )}
                </Panel>
            </div>
            <ConfirmDialog
                open={voiding}
                onOpenChange={setVoiding}
                title={`Void the payment of ${money(payment)}?`}
                description="Use this for a payment that was typed in wrongly. It no longer counts, and it cannot be matched any more. It stays in the list as voided, and its reference stays used. This cannot be undone; no money moves."
                action="Void payment"
                onConfirm={async () => {
                    const outcome = await onVoid();
                    if (!outcome.ok) return notDone('The payment was not voided.', outcome);
                    voided.current = true;
                    showMessage({ kind: 'done', title: `The payment of ${money(payment)} is voided.` });
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    if (!voided.current) return;
                    event.preventDefault();
                    document.querySelector<HTMLElement>('#main h1')?.focus();
                }}
            />
        </>
    );
}
