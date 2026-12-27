/** Offered in this order, as in the Vue form. A lead in another currency keeps it. */
const CURRENCIES = 'PHP USD JPY EUR GBP SGD AUD CAD HKD CNY KRW THB MYR IDR VND INR AED'.split(' ');
export const DEFAULT_CURRENCY = 'PHP';
export const currenciesWith = (current: string) =>
    CURRENCIES.includes(current) ? CURRENCIES : [...CURRENCIES, current];

/** How many decimals a currency has: none for JPY, three for KWD. */
export const decimalsOf = (currency: string) =>
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** The most digits that Laravel takes. */
const MOST_DIGITS = 18;

/** Of any size. It stays text all the way, because a JavaScript number would lose the last digits of a large amount. */
function minorOf(amount: string, currency: string): string | null {
    const decimals = decimalsOf(currency);
    const [, whole, fraction = ''] = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/.exec(amount.trim()) ?? [];
    if (!whole || fraction.length > decimals) return null;
    return String(BigInt(whole.replaceAll(',', '') + fraction.padEnd(decimals, '0')));
}

/** The exact number of minor units, or null if the text is not an amount of this currency that Laravel takes. */
export function toMinor(amount: string, currency: string): string | null {
    const minor = minorOf(amount, currency);
    return minor && minor.length <= MOST_DIGITS ? minor : null;
}

/** What is wrong with an amount that `toMinor` refuses. */
export function amountError(amount: string, currency: string): string {
    const decimals = decimalsOf(currency);
    if (minorOf(amount, currency) !== null) {
        return `Use ${MOST_DIGITS - decimals} digits or fewer${decimals ? ' before the decimal point' : ''}.`;
    }
    return decimals ? 'Enter an amount such as 1200 or 1200.50.' : `Enter a whole amount. ${currency} has no decimals.`;
}

/** The amount as it is typed. A whole amount has no decimals. */
export function fromMinor(minor: string, currency: string): string {
    const decimals = decimalsOf(currency);
    const padded = minor.padStart(decimals + 1, '0');
    const whole = padded.slice(0, padded.length - decimals);
    const fraction = padded.slice(padded.length - decimals);
    return /[1-9]/.test(fraction) ? `${whole}.${fraction}` : whole;
}
