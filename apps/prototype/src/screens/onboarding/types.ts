import type { OnboardingStatus, Outcome } from '../leads/types';

/*
 * What current endpoints return: App\Services\Onboarding (GET /onboarding-requests, GET /onboarding/form/{id}).
 *
 * Gaps to close before production:
 * - The form of a client gets only the label of the request. It does not name the workspace that asks, nor say until
 *   when the link works. The prototype therefore puts the name of the workspace into the label it suggests.
 * - A link that is wrong, used, expired or withdrawn gives the same 404, so the page cannot say which it is.
 * - No endpoint sends the day of a decision. It stands in `onboarding_events`.
 * - The detail of a lead has no `submitted_at` for its onboarding.
 * - The saved draft of a client is in the answer to the workspace before the client has agreed to share it.
 */

export interface ClientForm {
    business_name: string;
    contact_name: string;
    business_email: string;
    website: string;
    brief: string;
}

export interface Document {
    id: string;
    name: string;
    size: number;
    scan_state: 'pending' | 'clean' | 'rejected';
}

export interface Submission {
    revision: number;
    consent_at: string;
    snapshot: ClientForm;
    /** The names of the files that came with it. */
    documents: string[];
}

export interface OnboardingEmail {
    id: string;
    kind: 'invitation' | 'submitted' | 'corrected' | 'accepted';
    state: 'pending' | 'sent' | 'cancelled';
    created_at: string;
}

export interface OnboardingRequest {
    id: string;
    label: string;
    status: OnboardingStatus;
    version: number;
    pipeline_entry_id: string;
    brand_name: string;
    created_at: string;
    expires_at: string;
    submitted_at: string | null;
    decided_at: string | null;
    form: ClientForm;
    documents: Document[];
    correction_note: string;
    /** Newest first. */
    submissions: Submission[];
    /** Newest first. Only those who can write see them. */
    emails: OnboardingEmail[];
    notify_submission: boolean;
    /** Whether the link has been opened. It opens once. Prototype only: no endpoint says so. */
    opened: boolean;
}

export interface NewRequest {
    pipeline_entry_id: string;
    label: string;
    /** Empty if no email is asked for. */
    recipient: string;
    notify: boolean;
}

export interface OnboardingDesk {
    create: (input: NewRequest) => Promise<Outcome<string>>;
    review: (
        id: string,
        version: number,
        action: 'accept' | 'correct',
        note: string,
        recipient: string,
    ) => Promise<Outcome>;
    revoke: (id: string, version: number) => Promise<Outcome>;
    /** Replaces the link. The one before stops working. */
    renew: (id: string, version: number, input: { recipient: string; notify: boolean }) => Promise<Outcome>;
    /** The side of the client. */
    open: (id: string) => Promise<Outcome>;
    save: (id: string, version: number, form: ClientForm) => Promise<Outcome>;
    submit: (id: string, version: number, form: ClientForm) => Promise<Outcome>;
    upload: (id: string, version: number, file: { name: string; size: number }) => Promise<Outcome>;
    removeFile: (id: string, version: number, file: string) => Promise<Outcome>;
}

export const FILE_LIMIT = 5;
export const FILE_SIZE = 2 * 1024 * 1024;
export const LINK_DAYS = 7;
/** Rows in one answer of the list. */
export const REQUEST_PAGE = 20;
