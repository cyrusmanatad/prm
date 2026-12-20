import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { clock } from '../mock/workspaces';
import { stamp } from '../mock/leads';
import { BackToList } from '../screens/leads/record';
import type { Outcome } from '../screens/leads/types';
import { InvoiceEditor } from '../screens/money/editor';
import { InvoiceRecord } from '../screens/money/invoice';
import { MoneyList } from '../screens/money/list';
import { MatchDialog } from '../screens/money/match-dialog';
import type { Match } from '../screens/money/matches';
import {
    balanceOf,
    dayOf,
    draftsFor,
    leftOf,
    listInvoices,
    listPayments,
    notMatched,
    paymentsFor,
    receivedOn,
    smaller,
} from '../screens/money/model';
import { PaymentRecord } from '../screens/money/payment';
import { PaymentSheet, type PaymentStart } from '../screens/money/payment-sheet';
import { MONEY_PAGE, type Invoice, type Payment, type PaymentInput } from '../screens/money/types';
import { money, shortDay } from '../screens/shared/format';
import { AreaFrame, AreaState } from './area-frame';
import { areaSearch } from './area-search';
import { showMessage } from './messages';
import { useAreaList, useAreas } from './use-areas';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';

const TODAY = stamp(clock).slice(0, 10);

/** Invoice drafts and payments of a creator. Only the owner comes here. */
export function MoneyPage() {
    const { record } = usePlace();
    const { part } = areaSearch(useSearch({ strict: false }));
    if (record === 'new') return <NewInvoice />;
    if (!record) return <ListPage />;
    if (record.startsWith('pay-')) return <PaymentPage key={record} />;
    return part === 'edit' ? <EditInvoice key={record} /> : <InvoicePage key={record} />;
}

const withPart = (address: string, part: string) => `${address}${address.includes('?') ? '&' : '?'}part=${part}`;

/** Both stores, the currency that is used most, and the sheet to record a payment. */
function useMoney() {
    const place = usePlace();
    const { money: desk, books } = useAreas();
    const navigate = useNavigate();
    const [recording, setRecording] = useState<PaymentStart | null>(null);
    const href = (id: string) => place.href(`money/${id}`);

    /** Records a payment and, if it was opened from a draft, matches it. These are two requests. */
    async function record(input: PaymentInput, invoice?: Invoice): Promise<Outcome<string>> {
        const made = await desk!.recordPayment(input);
        if (!made.ok) return made;
        const payment = desk!.get().payments.find(({ id }) => id === made.value)!;
        const text = money(payment);
        if (!invoice) {
            showMessage({ kind: 'done', title: `${text} recorded.`, text: 'Match it to a draft when you know which.' });
            if (place.record !== undefined) void navigate({ href: href(payment.id) });
            return made;
        }
        const matched = await desk!.match({
            payment: payment.id,
            paymentVersion: payment.version,
            invoice: invoice.id,
            invoiceVersion: invoice.version,
            amount_minor: smaller(payment.amount_minor, balanceOf(invoice)),
        });
        if (matched.ok) {
            const left = desk!.get().payments.find(({ id }) => id === payment.id)!;
            showMessage({
                kind: 'done',
                title: `${text} recorded and matched.`,
                text:
                    leftOf(left) === '0'
                        ? undefined
                        : `${money({ currency: left.currency, amount_minor: leftOf(left) })} of it is not matched.`,
            });
        } else {
            showMessage({
                kind: matched.problem === 'conflict' ? 'conflict' : 'error',
                title: `${text} is recorded, but not matched`,
                text: notMatched(matched),
                action: { label: 'Open the payment', run: () => void navigate({ href: href(payment.id) }) },
            });
        }
        return made;
    }
    const sheet = (
        <PaymentSheet
            start={recording}
            onSave={(input) => record(input, recording?.invoice)}
            onClose={() => setRecording(null)}
        />
    );
    return { ...place, desk: desk!, books, navigate, href, setRecording, sheet };
}

function usualCurrency({ invoices, payments }: { invoices: Invoice[]; payments: Payment[] }) {
    return invoices[0]?.currency ?? payments[0]?.currency ?? 'EUR';
}

function ListPage() {
    const { experience, canWrite, href: pageHref } = usePlace();
    const { books, setRecording, sheet, href } = useMoney();
    const { filters, hrefWith, onChange, shown, onShow } = useAreaList(MONEY_PAGE);
    const part = filters.part === 'payments' ? 'payments' : 'invoices';
    return (
        <AreaFrame wide>
            <AreaState heading="Money" many={part}>
                <MoneyList
                    part={part}
                    invoices={listInvoices(books.invoices, part === 'invoices' ? filters.show : undefined, clock)}
                    payments={listPayments(books.payments, part === 'payments' ? filters.show : undefined)}
                    shown={shown}
                    now={clock}
                    canWrite={canWrite}
                    exports={experience === 'professional'}
                    hrefs={{
                        invoices: hrefWith({ part: undefined, show: undefined }),
                        payments: hrefWith({ part: 'payments', show: undefined }),
                        draft: pageHref('money/new'),
                        record: href,
                    }}
                    onFilter={(show) => onChange({ show })}
                    onShow={onShow}
                    onRecord={() => setRecording({ currency: usualCurrency(books), today: TODAY })}
                />
            </AreaState>
            {sheet}
        </AreaFrame>
    );
}

function NewInvoice() {
    const { workspace, view, href, listHref } = usePlace();
    const { desk, books, navigate } = useMoney();
    const { lead }: { lead?: string } = useSearch({ strict: false });
    const { records } = useDesk();
    const name = records.leads.find(({ id }) => id === lead)?.brand_name;
    return (
        <AreaFrame>
            <AreaState heading="Draft an invoice" many="draft">
                <InvoiceEditor
                    draftKey={`${workspace.id}/${view.data}/${name ?? ''}`}
                    currency={usualCurrency(books)}
                    recipient={name}
                    back={{ text: 'Cancel', href: listHref }}
                    onSave={(_, input) => desk.createInvoice(input)}
                    onSaved={(id) => {
                        showMessage({ kind: 'done', title: 'The draft is saved.' }, { stays: true });
                        void navigate({ href: href(`money/${id as string}`), replace: true });
                    }}
                />
            </AreaState>
        </AreaFrame>
    );
}

const MISSING = { title: 'This draft is not here', back: 'Back to Money' };

function EditInvoice() {
    const { record, listHref, canWrite, href, desk, books, navigate } = useMoney();
    const invoice = books.invoices.find(({ id }) => id === record);
    const editable = invoice && invoice.status === 'draft' && invoice.received_minor === '0' && canWrite;
    return (
        <AreaFrame>
            <AreaState
                heading="Edit the draft"
                many="draft"
                missing={
                    !editable && {
                        title: invoice ? 'This draft cannot be edited' : MISSING.title,
                        text: invoice
                            ? 'It is voided, or a payment is matched to it, or your access does not allow it.'
                            : undefined,
                        back: {
                            text: invoice ? 'Open the draft' : MISSING.back,
                            href: invoice ? href(invoice.id) : listHref,
                        },
                    }
                }
            >
                {invoice && (
                    <InvoiceEditor
                        draftKey={invoice.id}
                        invoice={invoice}
                        currency={invoice.currency}
                        back={{ text: 'Cancel', href: href(invoice.id) }}
                        onSave={(version, input) => desk.updateInvoice(invoice.id, version, input)}
                        onSaved={() => {
                            showMessage({ kind: 'done', title: 'Changes saved.' }, { stays: true });
                            void navigate({ href: href(invoice.id), replace: true });
                        }}
                    />
                )}
            </AreaState>
        </AreaFrame>
    );
}

function InvoicePage() {
    const { record, listHref, canWrite, href, desk, books, setRecording, sheet } = useMoney();
    const [matching, setMatching] = useState(false);
    const invoice = books.invoices.find(({ id }) => id === record);
    const unmatched = invoice ? paymentsFor(invoice, books.payments) : [];
    // Gap: a draft returns its matches without the id of the payment. Here they come from the list of payments.
    const matches = books.payments.flatMap((payment) =>
        payment.allocations
            .filter(({ invoice_id }) => invoice_id === record)
            .map((allocation): Match => ({
                ...allocation,
                payment: payment.id,
                currency: payment.currency,
                text: `Received ${receivedOn(payment, clock)}`,
                note: payment.evidence_reference,
                href: href(payment.id),
            })),
    );
    return (
        <AreaFrame>
            <BackToList href={listHref} label="Money" />
            <AreaState
                heading="Invoice draft"
                many="draft"
                missing={!invoice && { title: MISSING.title, back: { text: MISSING.back, href: listHref } }}
            >
                {invoice && (
                    <InvoiceRecord
                        invoice={invoice}
                        matches={matches}
                        unmatched={unmatched.length}
                        now={clock}
                        canWrite={canWrite}
                        editHref={withPart(href(invoice.id), 'edit')}
                        onRecord={() => setRecording({ invoice, currency: invoice.currency, today: TODAY })}
                        onMatch={() => setMatching(true)}
                        onUndo={({ payment, id }, reason) => desk.undoMatch(payment, id, reason)}
                        onVoid={() =>
                            desk.voidInvoice(
                                invoice.id,
                                desk.get().invoices.find(({ id }) => id === invoice.id)?.version ?? 0,
                            )
                        }
                    />
                )}
                {invoice && (
                    <MatchDialog
                        open={matching}
                        invoices={[invoice]}
                        payments={unmatched}
                        now={clock}
                        onClose={() => setMatching(false)}
                        onMatch={async (input) => {
                            const outcome = await desk.match(input);
                            if (outcome.ok) showMessage({ kind: 'done', title: 'The payment is matched.' });
                            return outcome;
                        }}
                    />
                )}
            </AreaState>
            {sheet}
        </AreaFrame>
    );
}

function PaymentPage() {
    const { record, listHref, canWrite, href, desk, books, setRecording, sheet } = useMoney();
    const [matching, setMatching] = useState(false);
    const payment = books.payments.find(({ id }) => id === record);
    const drafts = payment ? draftsFor(payment, books.invoices) : [];
    const link = (row?: Payment) =>
        row && { text: `${money(row)}, received ${shortDay(dayOf(row.received_on))}`, href: href(row.id) };
    return (
        <AreaFrame>
            <BackToList href={listHref} label="Money" />
            <AreaState
                heading="Payment"
                many="payment"
                missing={
                    !payment && { title: 'This payment is not here', back: { text: MISSING.back, href: listHref } }
                }
            >
                {payment && (
                    <>
                        <PaymentRecord
                            payment={payment}
                            matches={payment.allocations.map((allocation) => ({
                                ...allocation,
                                payment: payment.id,
                                currency: payment.currency,
                                text: allocation.recipient_name,
                                href: href(allocation.invoice_id),
                            }))}
                            drafts={drafts.length}
                            corrects={link(books.payments.find(({ id }) => id === payment.correction_of))}
                            correctedBy={link(books.payments.find(({ correction_of }) => correction_of === payment.id))}
                            now={clock}
                            canWrite={canWrite}
                            onMatch={() => setMatching(true)}
                            onUndo={({ id }, reason) => desk.undoMatch(payment.id, id, reason)}
                            onVoid={() =>
                                desk.voidPayment(
                                    payment.id,
                                    desk.get().payments.find(({ id }) => id === payment.id)?.version ?? 0,
                                )
                            }
                            onCorrect={() =>
                                setRecording({ corrects: payment, currency: payment.currency, today: TODAY })
                            }
                        />
                        <MatchDialog
                            open={matching}
                            invoices={drafts}
                            payments={[payment]}
                            now={clock}
                            onClose={() => setMatching(false)}
                            onMatch={async (input) => {
                                const outcome = await desk.match(input);
                                if (outcome.ok) showMessage({ kind: 'done', title: 'The payment is matched.' });
                                return outcome;
                            }}
                        />
                    </>
                )}
            </AreaState>
            {sheet}
        </AreaFrame>
    );
}
