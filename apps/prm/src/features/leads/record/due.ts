/*
 * The next action is one moment. It is typed and shown in the time zone of the browser, and sent in UTC, as the Vue
 * form does.
 */

/** The value of a `datetime-local` field. */
export function fieldValue(date: Date): string {
    const pad = (value: number, length = 2) => String(value).padStart(length, '0');
    const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Nine o'clock some days from now. */
export const inDays = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9);

export const DELAYS = [
    { text: 'Tomorrow', days: 1 },
    { text: 'In three days', days: 3 },
    { text: 'In a week', days: 7 },
];

/** For a date that was started and not completed. The browser gives an empty text for it. */
export const UNFINISHED_DATE = 'Complete the date and the time, or clear them.';
