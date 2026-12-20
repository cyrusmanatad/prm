import type { OnboardingStatus } from '../leads/types';
import { emailError } from '../shared/email';
import { count, daysAgo, shortDay } from '../shared/format';
import { FILE_LIMIT, FILE_SIZE, REQUEST_PAGE, type ClientForm, type OnboardingRequest } from './types';

export const FILTERS = ['submitted', 'draft', 'correction', 'accepted', 'revoked'] as const;
export type RequestFilter = OnboardingStatus | 'all';

/** GET /onboarding-requests. Without a choice it opens on what waits for a review, if anything does. */
export function listRequests(
    all: OnboardingRequest[],
    { q, show, shown = REQUEST_PAGE }: { q: string; show?: string; shown?: number },
) {
    const text = q.trim().toLowerCase();
    const found = all.filter(({ label, brand_name }) => `${label}\n${brand_name}`.toLowerCase().includes(text));
    const counts = Object.fromEntries(
        FILTERS.map((status) => [status, found.filter((row) => row.status === status).length]),
    ) as Record<OnboardingStatus, number>;
    const known = show === 'all' || (FILTERS as readonly string[]).includes(show ?? '');
    const waits = all.some(({ status }) => status === 'submitted');
    const status: RequestFilter = known ? (show as RequestFilter) : waits ? 'submitted' : 'all';
    const rows = status === 'all' ? found : found.filter((row) => row.status === status);
    return { status, counts, total: rows.length, all: found.length, rows: rows.slice(0, shown) };
}

/** Whether the link still opens the form or the session that came from it. */
export const linkWorks = ({ status, expires_at }: OnboardingRequest, now: Date) =>
    status !== 'revoked' && new Date(expires_at) > now;

/** What happened last to a request, in a few words, for its row. */
export function lastStep(request: OnboardingRequest, now: Date): string {
    const day = (at: string) => {
        const date = new Date(at);
        const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
        return daysAgo(date, now) === 0 ? 'today' : daysAgo(date, now) === 1 ? 'yesterday' : `${shortDay(date)}${year}`;
    };
    switch (request.status) {
        case 'draft':
            return linkWorks(request, now)
                ? `Link works until ${shortDay(new Date(request.expires_at))}`
                : 'The link has expired';
        case 'submitted':
            return `Answers received ${day(request.submitted_at!)}`;
        case 'correction':
            return `Asked for a change ${day(request.decided_at ?? request.created_at)}`;
        case 'accepted':
            return `Accepted ${day(request.decided_at ?? request.created_at)}`;
        case 'revoked':
            return `Access ended ${day(request.decided_at ?? request.created_at)}`;
    }
}

/** The form names the workspace nowhere else, so the title does. */
export const suggestedTitle = (workspace: string, client: string) => `${workspace} and ${client}`.slice(0, 160);

export const QUESTIONS: { key: keyof ClientForm; label: string }[] = [
    { key: 'business_name', label: 'Name or business' },
    { key: 'contact_name', label: 'Contact person' },
    { key: 'business_email', label: 'Email' },
    { key: 'website', label: 'Website' },
    { key: 'brief', label: 'What it is about' },
];

/** What is different from the answers that were sent the time before. */
export const changedSince = ({ submissions: [latest, before] }: OnboardingRequest): (keyof ClientForm)[] =>
    latest && before
        ? QUESTIONS.map(({ key }) => key).filter((key) => latest.snapshot[key] !== before.snapshot[key])
        : [];

export type ClientErrors = Partial<Record<keyof ClientForm, string>>;

/** What PATCH /onboarding/form/{id} refuses. Everything may be empty until the form is sent. */
export function checkDraft(form: ClientForm): ClientErrors {
    const errors: ClientErrors = {};
    if (form.business_name.length > 160) errors.business_name = 'Use 160 characters or fewer.';
    if (form.contact_name.length > 120) errors.contact_name = 'Use 120 characters or fewer.';
    const email = form.business_email.trim() && emailError(form.business_email);
    if (email) errors.business_email = email;
    if (form.website.trim() && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(form.website.trim()))
        errors.website = 'Start with https://, such as https://yourstudio.com.';
    if (form.brief.length > 5000) errors.brief = 'Use 5,000 characters or fewer.';
    return errors;
}

/** What POST /onboarding/form/{id}/submit refuses. */
export function checkAnswers(form: ClientForm): ClientErrors {
    const errors = checkDraft(form);
    if (!form.business_name.trim()) errors.business_name = 'Enter your name or the name of your business.';
    if (!form.contact_name.trim()) errors.contact_name = 'Enter who to talk to.';
    if (!form.business_email.trim()) errors.business_email = 'Enter the address that answers should go to.';
    if (!form.brief.trim()) errors.brief = 'Write a few words about the work.';
    return errors;
}

/** Why a file cannot be added, before anything is sent. */
export function checkFile({ name, size }: { name: string; size: number }, present: number): string | undefined {
    if (present >= FILE_LIMIT) return `You can add up to ${FILE_LIMIT} files. Remove one first.`;
    if (!/\.(pdf|png|jpe?g|txt)$/i.test(name)) return `${name} is not a PDF, PNG, JPEG or plain text file.`;
    if (size > FILE_SIZE) return `${name} is ${fileSize(size)}. A file can have up to 2 MB.`;
    return undefined;
}

export const fileSize = (bytes: number) =>
    bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** The list in one sentence. */
export function requestSummary(counts: Record<OnboardingStatus, number>, filtered: boolean, total: number): string {
    if (filtered)
        return total ? `${count(total, 'request')} ${total === 1 ? 'matches' : 'match'}.` : 'No request matches.';
    const waiting = counts.submitted;
    const open = counts.draft + counts.correction;
    return [
        waiting ? `${waiting} ${waiting === 1 ? 'waits' : 'wait'} for your review.` : 'Nothing waits for your review.',
        open ? `${open} ${open === 1 ? 'is' : 'are'} with the client.` : '',
    ]
        .filter(Boolean)
        .join(' ');
}
