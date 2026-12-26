import { z } from 'zod';
import { count, databaseInstant, id, message, version } from './shared.ts';

/** App\Enums\NextStep. */
export const nextStep = z.enum([
    'sign_in',
    'verify_email',
    'authenticator_setup',
    'authenticator_check',
    'account_closure',
    'google_link',
    'brand_request',
    'invitation',
    'choose_workspace',
    'app',
]);
export type NextStep = z.infer<typeof nextStep>;

export const workspaceSummary = z.object({
    id,
    name: z.string().min(1),
    kind: z.enum(['creator', 'brand']),
    experience: z.enum(['partner', 'professional']),
    role: z.enum(['owner', 'admin', 'manager', 'member', 'viewer']),
});
export type WorkspaceSummary = z.infer<typeof workspaceSummary>;

const plan = z.object({
    state: z.enum(['pending activation', 'scheduled', 'active', 'expired']),
    plan: z
        .object({
            id,
            name: z.string().min(1),
            version,
            assignment_version: version,
            starts_at: databaseInstant,
            ends_at: databaseInstant,
        })
        .nullable(),
    usage: z.array(z.object({ resource: z.string().min(1), limit: count, used: count })),
});

/** `plan` is null outside Professional workspaces. */
export const activeWorkspace = workspaceSummary.extend({ plan: plan.nullable() });
export type ActiveWorkspace = z.infer<typeof activeWorkspace>;

export const sessionContext = z.object({
    user: z.object({
        id: z.int().positive(),
        name: z.string(),
        email: z.email(),
        emailVerified: z.boolean(),
        appearance: z.enum(['purple', 'burgundy']),
    }),
    next: nextStep,
    workspace: activeWorkspace.nullable(),
    /** Why the workspace named by the request cannot be opened. */
    workspaceProblem: z.enum(['membership_revoked', 'workspace_suspended']).nullable(),
    workspaces: z.array(workspaceSummary),
    features: z.object({ google: z.boolean(), uploads: z.boolean(), unscannedUploads: z.boolean() }),
    platformAccess: z.boolean(),
});
export type SessionContext = z.infer<typeof sessionContext>;

export const signedIn = z.object({ verified: z.boolean(), next: nextStep });
export type SignedIn = z.infer<typeof signedIn>;

/** Answer of signing out and of the authenticator check. */
export const sessionStep = z.object({ message: message.min(1), next: nextStep });
export type SessionStep = z.infer<typeof sessionStep>;

export const enteredWorkspace = z.object({ workspace: activeWorkspace.nullable(), next: nextStep });
export type EnteredWorkspace = z.infer<typeof enteredWorkspace>;
