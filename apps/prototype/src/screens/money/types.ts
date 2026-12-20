import type { Outcome } from '../leads/types';

/*
 * What current endpoints return: App\Services\InvoiceDrafts (GET /finance/invoices) and App\Services\ManualPayments
 * (GET /finance/payments). Owners only.
 *
 * WeavDash keeps private drafts and receipts that were typed in. It issues and sends no invoice and moves no money, so
 * a draft has only two states, `draft` and `voided`. Due and received are worked out from its date and its receipts.
 *
 * Gaps to close before production:
 * - Both lists have one order, newest first, and cannot be searched, or filtered by what is due or past due.
 * - Home gets the number of drafts that are due this week, but not which ones.
 * - The list of drafts says how many lines each has, and not what they are for. The prototype shows the first line.
 * - A draft returns its matches with the amount, the day and the reference, but without the id of the payment, so it
 *   cannot lead there. The prototype finds the payment in the list of payments.
 * - A single payment has no endpoint: it can only be found on the pages of the list.
 * - Every refusal about money comes back under `version` with 409, also a reference that is already used, so only its
 *   text says which field it belongs to.
 * - Neither an invoice nor a payment names its lead or client.
 * - An invoice has no number and no date of its own.
 * - Only a Professional can download a CSV file.
 */

export interface InvoiceLine {
    description: string;
    quantity: number;
    unit_price_minor: string;
}

export interface Invoice {
    id: string;
    recipient_name: string;
    currency: string;
    /** A day without a time. */
    due_date: string | null;
    status: 'draft' | 'voided';
    version: number;
    lines: InvoiceLine[];
    total_minor: string;
    received_minor: string;
}

export interface Allocation {
    id: string;
    invoice_id: string;
    recipient_name: string;
    amount_minor: string;
    /** Set when the match was undone. It stays in the history. */
    reversal_reason: string | null;
}

export interface Payment {
    id: string;
    currency: string;
    amount_minor: string;
    received_on: string;
    evidence_reference: string;
    status: 'recorded' | 'voided';
    version: number;
    correction_of: string | null;
    allocated_minor: string;
    allocations: Allocation[];
}

export type InvoiceInput = Pick<Invoice, 'recipient_name' | 'currency' | 'due_date' | 'lines'>;
export type PaymentInput = Pick<
    Payment,
    'currency' | 'amount_minor' | 'received_on' | 'evidence_reference' | 'correction_of'
>;
export interface MatchInput {
    payment: string;
    paymentVersion: number;
    invoice: string;
    invoiceVersion: number;
    amount_minor: string;
}

export interface MoneyDesk {
    createInvoice: (input: InvoiceInput) => Promise<Outcome<string>>;
    updateInvoice: (id: string, version: number, input: InvoiceInput) => Promise<Outcome>;
    voidInvoice: (id: string, version: number) => Promise<Outcome>;
    recordPayment: (input: PaymentInput) => Promise<Outcome<string>>;
    match: (input: MatchInput) => Promise<Outcome>;
    undoMatch: (payment: string, allocation: string, reason: string) => Promise<Outcome>;
    voidPayment: (id: string, version: number) => Promise<Outcome>;
}

/** Rows in one answer of both lists. */
export const MONEY_PAGE = 25;
