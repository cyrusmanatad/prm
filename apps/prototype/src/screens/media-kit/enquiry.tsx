import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import { Status } from '@weavdash/ui/status';
import { Textarea } from '@weavdash/ui/textarea';
import { Wordmark } from '@weavdash/ui/logo';
import { Check } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { afterDraw } from '../../app/save';
import type { Outcome } from '../leads/types';
import { emailError } from '../shared/email';
import { TextLink } from '../shared/text-link';
import type { Enquiry } from './types';

const MESSAGE = 1000;

/** A page for a stranger who writes to a creator. */
export function EnquiryFrame({ children }: { children: ReactNode }) {
    return (
        <div className="mx-auto flex max-w-xl flex-col px-4 pt-5 pb-16 sm:px-6 sm:pt-8">
            <header>
                <Wordmark className="text-base [&_svg]:size-7" />
            </header>
            <main id="main" tabIndex={-1} className="mt-8 outline-none sm:mt-12">
                {children}
            </main>
        </div>
    );
}

/** The form that is off, revoked, expired or wrong. The server does not say which. */
export function EnquiryClosed() {
    return (
        <EnquiryFrame>
            <PageState kind="paused" heading="h1" title="This form is closed" className="px-0 py-4">
                The link may have expired or been turned off. Ask the person who shared it with you for another way.
            </PageState>
        </EnquiryFrame>
    );
}

/** Writes to a creator. `to` is the title of the public page; a lead link does not say whose it is. */
export function EnquiryForm({
    to,
    back,
    onSend,
    sent,
}: {
    to?: string;
    back?: { text: string; href: string };
    onSend: (enquiry: Enquiry) => Promise<Outcome<string>>;
    /** Shown below the thanks, with the id of the new lead. */
    sent: (lead: string) => ReactNode;
}) {
    const id = useId();
    const [form, setForm] = useState<Enquiry>({ brand_name: '', contact_name: '', email: '', message: '' });
    const [consent, setConsent] = useState(false);
    const [errors, setErrors] = useState<Partial<Record<keyof Enquiry | 'consent', string>>>({});
    const [problem, setProblem] = useState<string>();
    const [lead, setLead] = useState<string>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);
    const whom = to ?? 'the person who shared this link';

    const set = (key: keyof Enquiry, value: string) => {
        setForm({ ...form, [key]: value });
        setErrors({ ...errors, [key]: undefined });
    };
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = {
            brand_name: form.brand_name.trim() ? undefined : 'Enter the name of your company, or your own.',
            contact_name: form.contact_name.trim() ? undefined : 'Enter your name.',
            email: emailError(form.email),
            message: form.message.length > MESSAGE ? 'Use 1,000 characters or fewer.' : undefined,
            consent: consent ? undefined : 'Tick this to send your details.',
        };
        setErrors(found);
        const first = (Object.keys(found) as (keyof typeof found)[]).find((key) => found[key]);
        if (first) {
            document.getElementById(`${id}-${first}`)?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onSend({
            brand_name: form.brand_name.trim(),
            contact_name: form.contact_name.trim(),
            email: form.email.trim(),
            message: form.message.trim(),
        });
        busy.current = false;
        setPending(false);
        if (outcome.ok) {
            setLead(outcome.value);
            afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus());
        } else
            setProblem(
                outcome.problem === 'refused'
                    ? outcome.message
                    : outcome.problem === 'conflict'
                      ? 'This form was closed in the meantime.'
                      : 'There was no answer. What you typed is still here; try again.',
            );
    }

    if (lead) {
        return (
            <EnquiryFrame>
                <span className="grid size-9 place-items-center rounded-full bg-success text-primary-foreground">
                    <Check aria-hidden="true" strokeWidth={3} className="size-5" />
                </span>
                <h1 tabIndex={-1} className="mt-4 wrap-anywhere outline-none">
                    Your enquiry is sent
                </h1>
                <p className="mt-2 text-foreground-soft">
                    {to ?? 'The person who shared this link'} has your details now and can write to {form.email.trim()}.
                </p>
                {back && <TextLink href={back.href}>{back.text}</TextLink>}
                {sent(lead)}
            </EnquiryFrame>
        );
    }
    const field = (
        key: 'brand_name' | 'contact_name' | 'email',
        label: string,
        autoComplete: string,
        maxLength: number,
    ) => (
        <Field id={`${id}-${key}`} label={label} required error={errors[key]}>
            <Input
                type={key === 'email' ? 'email' : 'text'}
                autoComplete={autoComplete}
                maxLength={maxLength}
                value={form[key]}
                onChange={(event) => set(key, event.target.value)}
            />
        </Field>
    );
    return (
        <EnquiryFrame>
            <h1 tabIndex={-1} className="wrap-anywhere outline-none sm:text-2xl">
                {to ? `Write to ${to}` : 'Leave your details'}
            </h1>
            <p className="mt-2 text-foreground-soft">
                {to ?? 'The person who shared this link'} gets your details and can answer by email. You need no
                account.
            </p>
            <form noValidate onSubmit={(event) => void submit(event)} className="mt-7 flex flex-col gap-5">
                {problem && (
                    <Notice kind="error" title="Not sent">
                        <p>{problem}</p>
                    </Notice>
                )}
                {field('brand_name', 'Company or name', 'organization', 160)}
                {field('contact_name', 'Your name', 'name', 120)}
                {field('email', 'Email', 'email', 255)}
                {to && (
                    <Field
                        id={`${id}-message`}
                        label="Message"
                        hint="What you have in mind, with dates or a budget if you know them."
                        error={errors.message}
                    >
                        <Textarea
                            rows={5}
                            value={form.message}
                            onChange={(event) => set('message', event.target.value)}
                        />
                    </Field>
                )}
                <CheckboxField
                    id={`${id}-consent`}
                    label={`Share these details with ${whom} for this enquiry`}
                    required
                    error={errors.consent}
                >
                    <Checkbox
                        checked={consent}
                        onCheckedChange={(on) => {
                            setConsent(on === true);
                            setErrors({ ...errors, consent: undefined });
                        }}
                    />
                </CheckboxField>
                <Status>{pending ? 'Sending…' : ''}</Status>
                <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" pending={pending}>
                        Send
                    </Button>
                    {back && <TextLink href={back.href}>{back.text}</TextLink>}
                </div>
            </form>
        </EnquiryFrame>
    );
}
