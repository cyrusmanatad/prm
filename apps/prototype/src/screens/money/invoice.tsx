import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Ellipsis, Pencil, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { AppLink } from '../../app/app-link';
import { showMessage } from '../../app/messages';
import { notDone } from '../../app/use-areas';
import type { Outcome } from '../leads/types';
import { money } from '../shared/format';
import { Panel } from '../shared/panel';
import { Matches, type Match } from './matches';
import { balanceOf, dueOf, invoiceState } from './model';
import type { Invoice } from './types';

/** One draft: what it asks for, and what has come in for it. */
export function InvoiceRecord({
    invoice,
    matches,
    unmatched,
    now,
    canWrite,
    editHref,
    onRecord,
    onMatch,
    onUndo,
    onVoid,
}: {
    invoice: Invoice;
    matches: Match[];
    /** How many payments in this currency have something left for a draft. */
    unmatched: number;
    now: Date;
    canWrite: boolean;
    editHref: string;
    onRecord: () => void;
    onMatch: () => void;
    onUndo: (match: Match, reason: string) => Promise<Outcome>;
    onVoid: () => Promise<Outcome>;
}) {
    const [voiding, setVoiding] = useState(false);
    const voided = useRef(false);
    const state = invoiceState(invoice, now);
    const amount = (amount_minor: string) => money({ currency: invoice.currency, amount_minor });
    const draft = invoice.status === 'draft';
    const locked = invoice.received_minor !== '0';
    const open = draft && balanceOf(invoice) !== '0';
    return (
        <>
            <header className="mb-6">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0 flex-1 basis-full sm:basis-72">
                        <h1 tabIndex={-1} className="wrap-anywhere outline-none">
                            {invoice.recipient_name}
                        </h1>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground-soft">
                            <Badge variant={state.variant}>{state.label}</Badge>
                            {invoice.due_date ? `Due ${dueOf(invoice, now)}` : 'No due date'}
                        </p>
                    </div>
                    {draft && canWrite && (
                        <div className="flex flex-wrap items-center gap-2">
                            {open && (
                                <Button data-record="" onClick={onRecord}>
                                    <Plus aria-hidden="true" />
                                    Record a payment
                                </Button>
                            )}
                            {!locked && (
                                <>
                                    <Button asChild variant="secondary">
                                        <AppLink href={editHref}>
                                            <Pencil aria-hidden="true" />
                                            Edit
                                        </AppLink>
                                    </Button>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={`More for ${invoice.recipient_name}`}
                                            >
                                                <Ellipsis aria-hidden="true" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem variant="danger" onSelect={() => setVoiding(true)}>
                                                Void this draft
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </header>
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <Panel
                    title="What it asks for"
                    aside={<p className="text-sm text-foreground-muted">A private draft. It was not sent to anyone.</p>}
                >
                    <Lines invoice={invoice} amount={amount} />
                    <dl className="mt-4 ml-auto flex max-w-xs flex-col gap-1.5 border-t border-border pt-4 tabular-nums">
                        <Sum label="Total" value={amount(invoice.total_minor)} />
                        {draft && (
                            <>
                                <Sum label="Received" value={amount(invoice.received_minor)} />
                                <div className="flex flex-wrap items-baseline justify-between gap-x-6 text-lg font-semibold">
                                    <dt>Still to come</dt>
                                    <dd>{amount(balanceOf(invoice))}</dd>
                                </div>
                            </>
                        )}
                    </dl>
                </Panel>
                <Panel
                    title="What has come in"
                    aside={
                        open &&
                        canWrite &&
                        unmatched > 0 && (
                            <Button variant="ghost" data-match="" className="max-sm:-ml-4 sm:-mr-4" onClick={onMatch}>
                                Match a recorded payment
                            </Button>
                        )
                    }
                >
                    <Matches
                        matches={matches}
                        empty="No payment is matched to this draft."
                        canWrite={canWrite && draft}
                        onUndo={onUndo}
                    />
                    {locked && draft && canWrite && (
                        <p className="mt-3 text-sm text-foreground-muted">
                            While a payment is matched, the draft cannot be edited or voided. Undo the match first.
                        </p>
                    )}
                </Panel>
            </div>
            <ConfirmDialog
                open={voiding}
                onOpenChange={setVoiding}
                title={`Void the draft for ${invoice.recipient_name}?`}
                description={`Its ${amount(invoice.total_minor)} no longer counts as still to come, and it can no longer be edited or matched to a payment. It stays in the list as voided. This cannot be undone.`}
                action="Void draft"
                onConfirm={async () => {
                    const outcome = await onVoid();
                    if (!outcome.ok) return notDone('The draft was not voided.', outcome);
                    voided.current = true;
                    showMessage({ kind: 'done', title: `The draft for ${invoice.recipient_name} is voided.` });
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

const Sum = ({ label, value }: { label: string; value: string }) => (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <dt className="text-foreground-soft">{label}</dt>
        <dd>{value}</dd>
    </div>
);

/** A table where there is room. On a phone each line has its quantity and price under its name. */
function Lines({ invoice, amount }: { invoice: Invoice; amount: (minor: string) => string }) {
    return (
        <ul className="tabular-nums">
            {invoice.lines.map(({ description, quantity, unit_price_minor }, index) => (
                <li
                    key={index}
                    className="flex flex-wrap items-baseline justify-between gap-x-6 border-t border-border-subtle py-3 first:border-t-0"
                >
                    <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                        {description}
                        {quantity > 1 && (
                            <span className="block text-sm text-foreground-muted">
                                {quantity.toLocaleString('en')} × {amount(unit_price_minor)}
                            </span>
                        )}
                    </div>
                    <p className="shrink-0">{amount(String(BigInt(quantity) * BigInt(unit_price_minor)))}</p>
                </li>
            ))}
        </ul>
    );
}
