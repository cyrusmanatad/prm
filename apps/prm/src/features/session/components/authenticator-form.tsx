import { Button } from '@weavdash/ui/button';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { useState } from 'react';
import { useServices } from '../../../lib/session/context';
import { useStepForm } from '../lib/use-step-form';
import { EntryFrame } from './entry-frame';
import { FailureNotice } from './failure-notice';
import { SignOutButton, StillSignedIn, type FailedSignOut } from './sign-out-button';

/** The second part of signing in: a code of the authenticator app, or a saved recovery code. */
export function AuthenticatorForm({ signOut }: { signOut: FailedSignOut }) {
    const { session } = useServices();
    const [recovery, setRecovery] = useState(false);
    // The first form leaves the focus alone. One that was asked for gets it.
    const [changed, setChanged] = useState(false);
    const [checking, setChecking] = useState(false);
    const check = async (run: Promise<void>) => {
        setChecking(true);
        try {
            await run;
        } finally {
            setChecking(false);
        }
    };
    return (
        <EntryFrame
            title="Authenticator check"
            intro={
                recovery
                    ? 'Enter one of the recovery codes you saved when you set up your authenticator. Each code works once.'
                    : 'Open your authenticator app and enter the current code for WeavDash.'
            }
        >
            <StillSignedIn error={signOut.error} />
            {recovery ? (
                <CodeForm
                    key="recovery"
                    name="recovery_code"
                    label="Recovery code"
                    hint="Ten characters, for example ABCDE-FGHIJ."
                    missing="Enter a recovery code."
                    action="Use recovery code"
                    input={{ autoComplete: 'off', autoCapitalize: 'characters', maxLength: 40, autoFocus: changed }}
                    submit={(code) => check(session.recoverWithCode(code))}
                />
            ) : (
                <CodeForm
                    key="code"
                    name="code"
                    label="Authenticator code"
                    hint="Six digits. Each code works once."
                    missing="Enter the code from your app."
                    action="Verify and continue"
                    input={{ autoComplete: 'one-time-code', inputMode: 'numeric', autoFocus: changed }}
                    // Some apps show the code in two groups.
                    submit={(code) => check(session.verifyAuthenticator(code.replaceAll(/\s/g, '')))}
                />
            )}
            <div className="flex flex-wrap gap-2">
                <Button
                    variant="secondary"
                    // The answer belongs to the form that asked, and it may be a lockout.
                    disabled={checking}
                    onClick={() => {
                        setRecovery(!recovery);
                        setChanged(true);
                    }}
                >
                    {recovery ? 'Use my authenticator' : 'Use a recovery code'}
                </Button>
                <SignOutButton onTry={signOut.clear} />
            </div>
            <p className="text-sm text-foreground-soft">
                Lost your authenticator and your recovery codes? Contact support. After confirming your identity, an
                administrator can reset your authenticator.
            </p>
        </EntryFrame>
    );
}

function CodeForm({
    name,
    label,
    hint,
    missing,
    action,
    input,
    submit,
}: {
    name: 'code' | 'recovery_code';
    label: string;
    hint: string;
    missing: string;
    action: string;
    input: Pick<
        React.ComponentProps<'input'>,
        'autoComplete' | 'autoCapitalize' | 'inputMode' | 'maxLength' | 'autoFocus'
    >;
    submit: (code: string) => Promise<void>;
}) {
    const { form, pending, errors, error, onSubmit } = useStepForm({
        fields: { [name]: missing },
        secret: name,
        submit: (values) => submit((values[name] ?? '').trim()),
    });
    return (
        <>
            {Boolean(error) && <FailureNotice error={error} />}
            <form ref={form} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
                <Field label={label} hint={hint} error={errors[name]}>
                    <Input name={name} spellCheck={false} {...input} />
                </Field>
                <Button type="submit" pending={pending} className="self-start">
                    {action}
                </Button>
            </form>
        </>
    );
}
