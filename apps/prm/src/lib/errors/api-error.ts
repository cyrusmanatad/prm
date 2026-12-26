/** Every case of App\Http\ErrorCode. test/api-error.test.ts compares the two lists. */
export const SERVER_CODES = [
    'unauthenticated',
    'email_unverified',
    'owner_mfa_required',
    'admin_step_up_required',
    'account_closing',
    'account_suspended',
    'workspace_suspended',
    'membership_revoked',
    'workspace_required',
    'workspace_mismatch',
    'plan_inactive',
    'forbidden',
    'not_found',
    'version_conflict',
    'conflict',
    'csrf_expired',
    'quota_exceeded',
    'validation_failed',
    'rate_limited',
    'mail_paused',
    'unavailable',
    'server_error',
] as const;

export type ServerCode = (typeof SERVER_CODES)[number];

/** Raised by the client itself. */
export type ClientCode =
    /** No answer: offline, refused or cut off. */
    | 'network'
    /** No complete answer within the time limit. */
    | 'timeout'
    /** The caller withdrew the request. */
    | 'cancelled'
    /** Not JSON, or not the agreed shape. */
    | 'unexpected_answer'
    /** The workspace or the account of the request is no longer the current one. */
    | 'workspace_changed';

export type ErrorCode = ServerCode | ClientCode;

/** What the session does about an error, besides passing it to the caller. */
export type Reaction = 'none' | 'refresh_token' | 'reload_session' | 'leave_workspace' | 'end_session';

export const REACTIONS: Record<ErrorCode, Reaction> = {
    unauthenticated: 'end_session',
    account_suspended: 'end_session',

    membership_revoked: 'leave_workspace',
    workspace_suspended: 'leave_workspace',
    workspace_mismatch: 'leave_workspace',
    workspace_required: 'leave_workspace',

    email_unverified: 'reload_session',
    owner_mfa_required: 'reload_session',
    account_closing: 'reload_session',
    forbidden: 'reload_session',

    csrf_expired: 'refresh_token',

    // Wave 5 decides how the administration console asks for its step-up.
    admin_step_up_required: 'none',
    plan_inactive: 'none',
    not_found: 'none',
    version_conflict: 'none',
    conflict: 'none',
    quota_exceeded: 'none',
    validation_failed: 'none',
    rate_limited: 'none',
    mail_paused: 'none',
    unavailable: 'none',
    server_error: 'none',
    network: 'none',
    timeout: 'none',
    cancelled: 'none',
    unexpected_answer: 'none',
    workspace_changed: 'none',
};

/** Texts for codes whose server message is technical, or that have none. Others show the server's message. */
const MESSAGES: Partial<Record<ErrorCode, string>> = {
    unauthenticated: 'Your session ended. Sign in again to continue.',
    not_found: 'We could not find this.',
    csrf_expired: 'Your session was refreshed. Please try again.',
    rate_limited: 'Too many attempts. Wait a moment and try again.',
    unavailable: 'WeavDash is temporarily unavailable. Please try again later.',
    server_error: 'Something went wrong. Please try again.',
    network: 'WeavDash could not be reached. Check your connection and try again.',
    timeout: 'WeavDash took too long to answer.',
    cancelled: 'The request was cancelled.',
    unexpected_answer: 'WeavDash gave an unexpected answer. Please try again.',
    workspace_changed: 'The workspace changed before this was finished.',
};

/** Texts for codes that the server explains only sometimes. */
const FALLBACKS: Partial<Record<ErrorCode, string>> = {
    forbidden: 'You do not have access to this.',
};

export interface ApiErrorDetails {
    code: ErrorCode;
    /** Null when there was no answer. */
    status: number | null;
    /** The server's text. Used only for codes without a text of their own. */
    message?: string | undefined;
    fieldErrors?: Record<string, string[]>;
    /** The server's `X-Request-Id`, or an ID that starts with `local-` when the server gave none. */
    requestId: string;
    /** Seconds. */
    retryAfter?: number | null;
    method: string;
    /** The address without IDs or query, so that it can be logged. */
    route: string;
    /** `unexpected_answer`: names of the fields that did not match. Never their values. */
    fields?: string[];
    cause?: unknown;
}

/** The only error that a request raises. Anything else is a programming error. */
export class ApiError extends Error {
    override readonly name = 'ApiError';
    readonly code: ErrorCode;
    readonly status: number | null;
    readonly fieldErrors: Record<string, string[]>;
    readonly requestId: string;
    readonly retryAfter: number | null;
    readonly method: string;
    readonly route: string;
    readonly fields: string[];

    constructor(details: ApiErrorDetails) {
        const { code, message, cause } = details;
        super(
            MESSAGES[code] ?? (message || FALLBACKS[code] || MESSAGES.server_error),
            cause === undefined ? undefined : { cause },
        );
        this.code = code;
        this.status = details.status;
        this.fieldErrors = details.fieldErrors ?? {};
        this.requestId = details.requestId;
        this.retryAfter = details.retryAfter ?? null;
        this.method = details.method;
        this.route = details.route;
        this.fields = details.fields ?? [];
    }

    get reaction(): Reaction {
        return REACTIONS[this.code];
    }

    /** A read may be repeated by itself after these (C5). Whether a timeout belongs here is still open, so it does not. */
    get isTemporary(): boolean {
        return this.code === 'network' || this.status === 502 || this.status === 503 || this.status === 504;
    }

    /** The server may have saved this write although we cannot tell. Load the record again before repeating it. */
    get isOutcomeUnknown(): boolean {
        if (this.method === 'GET' || this.code === 'workspace_changed') return false;
        return this.status === null || this.status === 502 || this.status === 504 || this.code === 'unexpected_answer';
    }

    /** Safe to log or report: no message, no values and no IDs of records. */
    get diagnostics() {
        const { code, status, requestId, method, route, fields } = this;
        return { code, status, requestId, method, route, fields };
    }
}

/** An error that the client finds by itself, outside a request. */
export const clientError = (code: ClientCode, method: string, route: string): ApiError =>
    new ApiError({ code, status: null, requestId: `local-${crypto.randomUUID()}`, method, route });

/** The code for an error answer that names none we know, as App\Http\ErrorCode::ofStatus does. */
export function codeOfStatus(status: number): ServerCode {
    if (status === 401) return 'unauthenticated';
    if (status === 403) return 'forbidden';
    if (status === 404 || status === 405) return 'not_found';
    if (status === 409) return 'conflict';
    if (status === 419) return 'csrf_expired';
    if (status === 429) return 'rate_limited';
    if (status === 503) return 'unavailable';
    return status >= 500 ? 'server_error' : 'validation_failed';
}
