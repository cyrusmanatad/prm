import { describe, expect, test } from 'vitest';
import { leadRecord } from '../src/features/leads/api/schemas';
import { wordsFor } from '../src/features/leads/lib/words';
import { currenciesWith, fromMinor, toMinor } from '../src/features/leads/record/amount';
import {
    emptyForm,
    formOf,
    inputOf,
    leadFormSchema,
    mergeForm,
    placeErrors,
    sameForm,
    withNextAction,
    type LeadForm,
} from '../src/features/leads/record/lead-form';
import { isUnclear, reasonOf } from '../src/features/leads/move/problem';
import { ApiError, type ErrorCode } from '../src/lib/errors/api-error';
import { recorded } from './support/recorded';

const words = wordsFor({ experience: 'partner' });
const { entry: lead } = leadRecord.parse(recorded('get-pipeline-entry/success').body);
const typed = (changes: Partial<LeadForm>): LeadForm => ({ ...emptyForm(), brand_name: 'Aster', ...changes });

describe('money', () => {
    test.each([
        ['1200', 'PHP', '120000'],
        ['1200.5', 'PHP', '120050'],
        ['1,200.50', 'EUR', '120050'],
        ['0.05', 'USD', '5'],
        ['007', 'USD', '700'],
        ['1200', 'JPY', '1200'],
        ['1.234', 'KWD', '1234'],
        // More than a JavaScript number can hold exactly.
        ['9999999999999999.99', 'USD', '999999999999999999'],
        ['123456789012345678', 'JPY', '123456789012345678'],
    ])('%s %s is sent as %s', (amount, currency, minor) => {
        expect(toMinor(amount, currency)).toBe(minor);
        expect(toMinor(fromMinor(minor, currency), currency)).toBe(minor);
    });

    test.each([
        ['1200.5', 'JPY'],
        ['1.005', 'PHP'],
        ['1,5', 'EUR'],
        ['12,00', 'EUR'],
        ['-1', 'PHP'],
        ['1e3', 'PHP'],
        ['.5', 'PHP'],
        ['ten', 'PHP'],
        ['10000000000000000', 'USD'],
    ])('%s %s is no amount', (amount, currency) => expect(toMinor(amount, currency)).toBeNull());

    test('a currency that is not common stays a choice', () => {
        expect(currenciesWith('CHF')).toContain('CHF');
        expect(currenciesWith('PHP').filter((code) => code === 'PHP')).toHaveLength(1);
    });
});

describe('the shape of the form', () => {
    const errorsOf = (form: LeadForm) =>
        Object.fromEntries(
            (leadFormSchema(words).safeParse(form).error?.issues ?? []).map(({ path, message }) => [path[0], message]),
        ) as Partial<LeadForm>;

    test('a name is enough', () => expect(errorsOf(typed({}))).toEqual({}));

    test('says what is wrong with each field', () => {
        const wrong = {
            brand_name: ' ',
            amount: '12.5',
            currency: 'JPY',
            contact_email: 'ana',
            notes: 'x'.repeat(5001),
        };
        expect(errorsOf(typed(wrong))).toEqual({
            brand_name: 'Enter the name of the brand.',
            amount: 'Enter a whole amount. JPY has no decimals.',
            contact_email: 'Enter a full address, such as name@brand.com.',
            notes: 'Use 5,000 characters or fewer.',
        });
    });

    test('an address needs an ending, unless the lead has it already', () => {
        for (const [contact_email, error] of [
            ['ana@brand', 'Add an ending, such as name@brand.com.'],
            ['ana@brand.', 'Add an ending, such as name@brand.com.'],
            ['ana.cruz', 'Enter a full address, such as name@brand.com.'],
            ['@brand.com', 'Enter a full address, such as name@brand.com.'],
            [' ana@mail.brand.com ', undefined],
        ] as const)
            expect(errorsOf(typed({ contact_email })).contact_email, contact_email).toBe(error);
        const of = (contact_email: string) =>
            leadFormSchema(words, 'ana@localhost').safeParse(typed({ contact_email })).success;
        expect([of('ana@localhost'), of('ana@brand')]).toEqual([true, false]);
    });

    test('says how large an amount can be', () => {
        const amount = (value: string, currency: string) => errorsOf(typed({ amount: value, currency })).amount;
        expect(amount('9'.repeat(17), 'PHP')).toBe('Use 16 digits or fewer before the decimal point.');
        expect(amount('9'.repeat(16) + '.99', 'PHP')).toBeUndefined();
        expect(amount('9'.repeat(19), 'JPY')).toBe('Use 18 digits or fewer.');
        expect(amount('9'.repeat(19) + 'x', 'PHP')).toBe('Enter an amount such as 1200 or 1200.50.');
    });

    test('does not refuse what Laravel takes', () => {
        // 160 characters for Laravel, 320 for JavaScript.
        expect(errorsOf(typed({ brand_name: '🌱'.repeat(160), contact_email: 'dee dune@example.test' }))).toEqual({});
    });
});

describe('what is sent', () => {
    test('an untouched form sends the lead as it is', () => {
        const exact = { ...lead, next_action_due: '2026-02-01T09:00:42+00:00' };
        const { brand_name, contact_name, contact_email, notes, value_minor, currency, next_action_due } = exact;
        const details = { brand_name, contact_name, contact_email, notes, value_minor, currency, next_action_due };
        expect(inputOf(formOf(exact), exact)).toEqual(details);
        expect(withNextAction(exact, null)).toEqual({ ...details, next_action_due: null });
    });

    test('a time is typed in the local time zone and sent in UTC', () => {
        const due = inputOf(typed({ next_action_due: '2026-12-28T09:30' })).next_action_due;
        expect(due).toBe(new Date(2026, 11, 28, 9, 30).toISOString());
        expect(due).toMatch(/T.*Z$/);
        expect(formOf({ ...lead, next_action_due: due }).next_action_due).toBe('2026-12-28T09:30');
    });

    test('empty fields clear their value', () => {
        expect(inputOf(typed({ contact_name: ' ', notes: ' ' }), lead)).toEqual({
            brand_name: 'Aster',
            contact_name: null,
            contact_email: null,
            notes: '',
            value_minor: '0',
            currency: 'PHP',
            next_action_due: null,
        });
    });
});

describe('someone else saved first', () => {
    const base = formOf(lead);

    test('untouched fields take the latest value, touched ones stay', () => {
        const mine = { ...base, notes: 'Mine', contact_name: 'Ana C.' };
        const latest = { ...base, notes: 'Theirs', brand_name: 'Aster & Co', contact_name: 'Ana C.' };
        const { form, clashes, changed } = mergeForm(base, mine, latest);
        expect(form).toEqual({ ...mine, brand_name: 'Aster & Co' });
        expect(clashes).toEqual({ notes: 'Theirs' });
        expect(changed).toEqual(['brand_name', 'contact_name', 'notes']);
    });

    test('an amount never moves to the currency of someone else', () => {
        const mine = { ...base, amount: '500' };
        const { form, clashes } = mergeForm(base, mine, { ...base, currency: 'USD' });
        expect([form.amount, form.currency]).toEqual(['500', 'PHP']);
        expect(clashes).toEqual({ amount: base.amount, currency: 'USD' });
    });

    test('spaces at the ends are no change', () =>
        expect(sameForm(base, { ...base, notes: `${base.notes} ` })).toBe(true));
});

test('each error of a 422 has a place', () => {
    const { errors } = recorded('post-pipeline/validation-failed').body as { errors: Record<string, string[]> };
    const { fields, rest } = placeErrors({ ...errors, version: ['The version field is required.'] });
    expect(Object.keys(fields).sort()).toEqual([
        'amount',
        'brand_name',
        'contact_email',
        'currency',
        'next_action_due',
    ]);
    expect(rest).toEqual(['The version field is required.']);
});

test('says why a write was refused', () => {
    const failure = (code: ErrorCode, details = {}, offline = false) => ({
        error: new ApiError({ code, status: null, requestId: 'x', method: 'POST', route: '/pipeline', ...details }),
        offline,
    });
    expect(reasonOf(failure('rate_limited', { status: 429, retryAfter: 30 }))).toContain('in 30 seconds');
    expect(reasonOf(failure('network', {}, true))).toContain('You are offline');
    expect(reasonOf(failure('forbidden', { status: 403, message: '' }))).toBe('You do not have access to this.');
    expect([isUnclear(failure('timeout')), isUnclear(failure('network', {}, true))]).toEqual([true, false]);
    expect(isUnclear(failure('server_error', { status: 500 }))).toBe(false);
});
