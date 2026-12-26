import type { z } from 'zod';
import { createdLead, leadList, leadRecord } from './leads.ts';
import { enteredWorkspace, sessionContext, sessionStep, signedIn } from './session.ts';
import { done, problem } from './shared.ts';

/** The body of every answer that is not a success. */
export { problem };

/** The body of a success, by endpoint as named in manifest.json. */
export const answers: Record<string, z.ZodType> = {
    'post-login': signedIn,
    'post-logout': sessionStep,
    'post-account-authenticator-verify': sessionStep,
    'post-account-authenticator-recover': sessionStep,
    'get-session-context': sessionContext,
    'post-workspace-enter': enteredWorkspace,
    'post-workspace-select': done,
    'get-pipeline': leadList,
    'get-pipeline-entry': leadRecord,
    'post-pipeline': createdLead,
    'patch-pipeline-entry': done,
    'post-pipeline-entry-stage': done,
};
