/** An amount in minor units of one currency. Amounts in different currencies are never added together. */
export interface Money {
    currency: string;
    amount_minor: string;
}

const DAY = 86_400_000;

/** The exact amount. A whole amount has no decimals. */
export function money({ currency, amount_minor }: Money): string {
    const format = (minimumFractionDigits?: number) =>
        new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits });
    const amount = Number(amount_minor) / 10 ** (format().resolvedOptions().maximumFractionDigits ?? 2);
    return format(Number.isInteger(amount) ? 0 : undefined).format(amount);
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

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/** The number that opens a sentence: a word up to ten. */
export const opening = (value: number) => WORDS[value] ?? value.toLocaleString('en');

export function greeting(now: Date): string {
    const hour = now.getHours();
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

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
