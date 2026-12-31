import { z } from 'zod';
import type { LeadDetail } from '../api/schemas.ts';
import type { LeadInput } from '../api/writes';
import type { Words } from '../lib/words';
import { amountError, DEFAULT_CURRENCY, fromMinor, toMinor } from './amount';
import { fieldValue } from './due';

/** What is typed. Every field is text. */
export interface LeadForm {
    brand_name: string;
    amount: string;
    currency: string;
    next_action_due: string;
    contact_name: string;
    contact_email: string;
    notes: string;
}
export type FieldName = keyof LeadForm;
/** In the order of the screen. */
export const FIELDS: FieldName[] = [
    'brand_name',
    'amount',
    'currency',
    'next_action_due',
    'contact_name',
    'contact_email',
    'notes',
];

export const labelsOf = (words: Words): Record<FieldName, string> => ({
    brand_name: words.name,
    amount: 'Value',
    currency: 'Currency',
    next_action_due: 'Next action',
    contact_name: 'Contact',
    contact_email: 'Email',
    notes: 'Private notes',
});

/** Laravel counts characters, and not the two halves that JavaScript sees in an emoji. */
const atMost = (limit: number) => (value: string) => Array.from(value.trim()).length <= limit;
const tooLong = (limit: number) => `Use ${limit.toLocaleString('en')} characters or fewer.`;
const text = (limit: number) => z.string().refine(atMost(limit), tooLong(limit));

/** Checks only the shape, so that a slip is said at once. Laravel decides. An email that is saved already may stay. */
export const leadFormSchema = (words: Words, savedEmail = '') =>
    z
        .object({
            brand_name: text(160).refine(
                (value) => value.trim() !== '',
                `Enter the name of the ${words.one === 'client' ? 'client' : 'brand'}.`,
            ),
            amount: z.string(),
            currency: z.string(),
            next_action_due: z
                .string()
                .refine((value) => !value || !Number.isNaN(Date.parse(value)), 'Enter a date and a time.'),
            contact_name: text(120),
            contact_email: text(255).superRefine((value, context) => {
                const email = value.trim();
                if (!email || email === savedEmail.trim()) return;
                const message = !/^[^@].*@.*[^@]$/.test(email)
                    ? 'Enter a full address, such as name@brand.com.'
                    : !/@.*[^.]\.[^.]+$/.test(email)
                      ? 'Add an ending, such as name@brand.com.'
                      : null;
                if (message) context.addIssue({ code: 'custom', message });
            }),
            notes: text(5000),
        })
        .superRefine(({ amount, currency }, context) => {
            if (!amount.trim() || toMinor(amount, currency) !== null) return;
            context.addIssue({ code: 'custom', path: ['amount'], message: amountError(amount, currency) });
        });

export const emptyForm = (): LeadForm => ({
    brand_name: '',
    amount: '',
    currency: DEFAULT_CURRENCY,
    next_action_due: '',
    contact_name: '',
    contact_email: '',
    notes: '',
});

export const formOf = (lead: LeadDetail): LeadForm => ({
    brand_name: lead.brand_name,
    // No value is stored as 0, so 0 is shown as empty.
    amount: lead.value_minor === '0' ? '' : fromMinor(lead.value_minor, lead.currency),
    currency: lead.currency,
    next_action_due: lead.next_action_due ? fieldValue(new Date(lead.next_action_due)) : '',
    contact_name: lead.contact_name ?? '',
    contact_email: lead.contact_email ?? '',
    // As a text area gives it back.
    notes: lead.notes.replaceAll('\r\n', '\n'),
});

/** What to send for a form that passed the schema. `lead` is the one it started from. */
export function inputOf(form: LeadForm, lead?: LeadDetail): LeadInput {
    const isSameTime = lead && form.next_action_due === formOf(lead).next_action_due;
    return {
        brand_name: form.brand_name.trim(),
        contact_name: form.contact_name.trim() || null,
        contact_email: form.contact_email.trim() || null,
        notes: form.notes.trim(),
        value_minor: toMinor(form.amount.trim() || '0', form.currency) ?? '0',
        currency: form.currency,
        // The field has no seconds, so an untouched time is sent as it came.
        next_action_due: isSameTime
            ? lead.next_action_due
            : form.next_action_due
              ? new Date(form.next_action_due).toISOString()
              : null,
    };
}

/** All details of a lead unchanged, with another next action: Laravel wants the others too. */
export const withNextAction = (lead: LeadDetail, due: Date | null): LeadInput => ({
    brand_name: lead.brand_name,
    contact_name: lead.contact_name,
    contact_email: lead.contact_email,
    notes: lead.notes,
    value_minor: lead.value_minor,
    currency: lead.currency,
    next_action_due: due && due.toISOString(),
});

export const sameForm = (a: LeadForm, b: LeadForm) => FIELDS.every((name) => a[name].trim() === b[name].trim());

/** An amount means nothing without its currency, so the two are kept or replaced together. */
const UNITS: FieldName[][] = [
    ['amount', 'currency'],
    ...FIELDS.filter((name) => !/amount|currency/.test(name)).map((name) => [name]),
];

/**
 * The lead was changed while the form was open. Fields that were not touched take the latest value, the others keep
 * what was typed. `clashes` are the fields that both changed, with the value that is saved now. `changed` are all
 * fields that someone else changed.
 */
export function mergeForm(base: LeadForm, mine: LeadForm, latest: LeadForm) {
    const form = { ...mine };
    const clashes: Partial<LeadForm> = {};
    const differs = (a: LeadForm, b: LeadForm) => (name: FieldName) => a[name].trim() !== b[name].trim();
    for (const unit of UNITS) {
        if (!unit.some(differs(latest, base))) continue;
        const isTouched = unit.some(differs(mine, base));
        for (const name of unit) {
            if (!isTouched) form[name] = latest[name];
            else if (differs(latest, mine)(name)) clashes[name] = latest[name];
        }
    }
    return { form, clashes, changed: FIELDS.filter(differs(latest, base)) };
}

/** The fields of Laravel that have another name here. */
const NAMES: Record<string, FieldName> = { value_minor: 'amount' };

/** Puts the errors of a 422 at their fields. `rest` are the texts that have no field here. */
export function placeErrors(errors: Record<string, string[]>) {
    const fields: Partial<LeadForm> = {};
    const rest: string[] = [];
    for (const [key, texts] of Object.entries(errors)) {
        const name = NAMES[key] ?? FIELDS.find((field) => field === key);
        if (name) fields[name] = texts.join(' ');
        else rest.push(...texts);
    }
    return { fields, rest };
}
