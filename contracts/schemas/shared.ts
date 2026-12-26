import { z } from 'zod';

/** Not limited to one version of UUID, like the database. */
export const id = z.guid();
export const instant = z.iso.datetime({ offset: true });
/** PostgreSQL's own text form, which the plan of a workspace still uses. */
export const databaseInstant = z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}(:\d{2})?$/);
/** Money in minor units stays a string: the largest amount does not fit a JavaScript number. */
export const minorAmount = z.string().regex(/^(0|[1-9]\d*)$/);
export const currency = z.string().regex(/^[A-Z]{3}$/);
export const count = z.int().nonnegative();
export const version = z.int().positive();
/** Written for the person. Empty in some 403 and 404 answers, so the client needs its own text for each code. */
export const message = z.string();

/** App\Http\ErrorCode. */
export const errorCode = z.enum([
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
]);
export type ErrorCode = z.infer<typeof errorCode>;

/** The body of every answer with a status of 400 or more. `errors` names the fields of a form. */
export const problem = z.object({
    code: errorCode,
    message,
    errors: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
});
export type Problem = z.infer<typeof problem>;

/** The answer of a change that returns no record. */
export const done = z.object({ message: message.min(1) });
export type Done = z.infer<typeof done>;
