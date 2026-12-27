import { Button } from '@weavdash/ui/button';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { TextLink } from '@weavdash/ui/link';
import { Notice } from '@weavdash/ui/notice';
import { useServices } from '../../../lib/session/context';
import type { EndReason } from '../../../lib/session/session';
import type { EntrySearch } from '../lib/entry-search';
import { useStepForm } from '../lib/use-step-form';
import { EntryFrame } from './entry-frame';
import { FailureNotice } from './failure-notice';

const ENDED: Record<EndReason, { kind: 'done' | 'paused' | 'error'; title: string }> = {
    signed_out: { kind: 'done', title: 'You are signed out.' },
    session_ended: { kind: 'paused', title: 'Your session ended. Sign in again to continue.' },
    account_suspended: { kind: 'error', title: 'This account’s access is suspended. Contact support.' },
    user_changed: { kind: 'paused', title: 'Another account signed in or out in this browser. Sign in to continue.' },
};

export function SignInForm({ ended }: { ended: EntrySearch['ended'] }) {
    const { session } = useServices();
    const { form, pending, errors, error, onSubmit } = useStepForm({
        fields: { email: 'Enter your email address.', password: 'Enter your password.' },
        secret: 'password',
        submit: ({ email, password }) => session.signIn({ email: email.trim(), password }),
        // Another tab was faster. The session then says who that is.
        onConflict: () => session.reload(),
    });
    const notice = ended && ENDED[ended];
    return (
        <EntryFrame title="Sign in to WeavDash">
            {error ? <FailureNotice error={error} /> : notice && <Notice {...notice} />}
            <form ref={form} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
                <Field label="Email address" error={errors.email}>
                    <Input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} />
                </Field>
                <Field label="Password" error={errors.password}>
                    <Input name="password" type="password" autoComplete="current-password" />
                </Field>
                <Button type="submit" pending={pending} className="self-start">
                    Sign in
                </Button>
            </form>
            <p className="text-sm text-foreground-soft">
                To use Google, create an account or set a new password, go to the{' '}
                <TextLink href="/login">current sign-in page</TextLink>.
            </p>
        </EntryFrame>
    );
}
