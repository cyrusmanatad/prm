/** An amount in minor units of one currency. Amounts in different currencies are never added together. */
export interface Money {
    currency: string;
    amount_minor: string;
}

const DAY = 86_400_000;

/** The exact amount, also above the largest whole number of JavaScript. A whole amount has no decimals. */
export function money({ currency, amount_minor }: Money): string {
    const format = (minimumFractionDigits?: number) =>
        new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits });
    const digits = format().resolvedOptions().maximumFractionDigits ?? 2;
    const padded = amount_minor.padStart(digits + 1, '0');
    const whole = padded.slice(0, padded.length - digits);
    const fraction = padded.slice(padded.length - digits);
    const isWhole = !/[1-9]/.test(fraction);
    // `format` takes a decimal text and keeps every digit. The types of ES2022 do not know that yet.
    return format(isWhole ? 0 : undefined).format((isWhole ? whole : `${whole}.${fraction}`) as unknown as number);
}

/** One amount for each currency, never added together. */
export const moneyList = (totals: Money[]) => new Intl.ListFormat('en-GB').format(totals.map(money));

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
/** Whole calendar days from `date` to `now`. Positive is in the past. */
export const daysAgo = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / DAY);

const part = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat('en-GB', options);
    return (date: Date) => format.format(date);
};
export const time = part({ hour: '2-digit', minute: '2-digit' });
export const longDay = (date: Date) =>
    `${part({ weekday: 'long' })(date)} ${part({ day: 'numeric', month: 'long' })(date)}`;
export const fullDate = part({ day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (date: Date) =>
    `${part({ weekday: 'short' })(date)} ${part({ day: 'numeric', month: 'short' })(date)}`;

export function dayName(date: Date, now: Date): string {
    const days = daysAgo(date, now);
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days === -1 ? 'Tomorrow' : shortDay(date);
}

const plural = new Intl.PluralRules('en');
export const count = (value: number, one: string, many = `${one}s`) =>
    `${value.toLocaleString('en')} ${plural.select(value) === 'one' ? one : many}`;

/** When something is due: "Tomorrow 09:00", "Since 09:00" or "2 days late". */
export function dueText(at: Date, now: Date): string {
    const days = daysAgo(at, now);
    if (at >= now) return `${dayName(at, now)} ${time(at)}`;
    return days === 0 ? `Since ${time(at)}` : `${count(days, 'day')} late`;
}

/** A date with its time, and with the year when it is another one: "Fri 8 Jan 2027, 10:00". */
export function dayAndTime(at: Date, now: Date): string {
    const year = at.getFullYear() === now.getFullYear() ? '' : ` ${at.getFullYear()}`;
    return `${shortDay(at)}${year}, ${time(at)}`;
}
