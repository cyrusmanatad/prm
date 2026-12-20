import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Status } from '@weavdash/ui/status';
import { useId, useRef, useState, type FormEvent } from 'react';
import { AppLink } from '../../app/app-link';
import { ONBOARDING } from '../leads/model';
import type { LeadDetail, Outcome } from '../leads/types';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import { checkEmail, EmailChoice, NO_EMAIL, recipientOf } from './email-choice';
import { suggestedTitle } from './model';
import { LINK_DAYS, type NewRequest } from './types';

/** How many leads the product offers here. */
const OFFERED = 100;

/** Starts a request for one lead. The link comes next, on the page of the request. */
export function StartOnboarding({
    leads,
    chosen,
    workspace,
    words,
    back,
    requestHref,
    onSave,
    onCreated,
}: {
    leads: LeadDetail[];
    /** The lead that the page was opened for. */
    chosen?: string;
    workspace: string;
    words: Words;
    back: { text: string; href: string };
    requestHref: (id: string) => string;
    onSave: (input: NewRequest) => Promise<Outcome<string>>;
    onCreated: (id: string, name: string, emailed: boolean) => void;
}) {
    const prefix = useId();
    const offered = leads.filter(({ stage, id }) => stage !== 'lost' || id === chosen).slice(0, OFFERED);
    const own = leads.find(({ id }) => id === chosen);
    if (own && !offered.includes(own)) offered.unshift(own);
    const [lead, setLead] = useState(own?.id ?? '');
    const suggestion = (id: string) => {
        const name = leads.find((row) => row.id === id)?.brand_name;
        return name ? suggestedTitle(workspace, name) : '';
    };
    const [label, setLabel] = useState(() => suggestion(own?.id ?? ''));
    const [email, setEmail] = useState(NO_EMAIL);
    const [notify, setNotify] = useState(false);
    const [errors, setErrors] = useState<{ lead?: string; label?: string; email?: string }>({});
    const [problem, setProblem] = useState<string>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);
    const row = leads.find(({ id }) => id === lead);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = {
            lead: row ? undefined : `Choose the ${words.one} this is for.`,
            label: !label.trim()
                ? 'Give it a title. Your client sees it.'
                : label.length > 160
                  ? 'Use 160 characters or fewer.'
                  : undefined,
            email: checkEmail(email),
        };
        setErrors(found);
        const first = (['lead', 'label', 'email'] as const).find((name) => found[name]);
        if (first) return document.getElementById(`${prefix}-${first}`)?.focus();
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onSave({
            pipeline_entry_id: lead,
            label: label.trim(),
            recipient: recipientOf(email),
            notify,
        });
        busy.current = false;
        setPending(false);
        if (outcome.ok) onCreated(outcome.value, row!.brand_name, email.on);
        else
            setProblem(
                outcome.problem === 'refused'
                    ? outcome.message
                    : 'WeavDash did not answer. What you typed is still here; try again.',
            );
    }

    return (
        <div className="max-w-xl">
            <h1 tabIndex={-1} className="outline-none">
                Start onboarding
            </h1>
            <p className="mt-1 text-foreground-soft">
                Your client gets a private form for their details, what the work is about and reference files. You check
                the answers before you accept them.
            </p>
            <form
                noValidate
                onSubmit={(event) => void submit(event)}
                className="mt-6 flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
            >
                {problem && (
                    <Notice kind="error" title="Not started">
                        <p>{problem}</p>
                    </Notice>
                )}
                <div>
                    <Field id={`${prefix}-lead`} label={words.One} required error={errors.lead}>
                        <Select
                            value={lead}
                            placeholder={`Choose a ${words.one}`}
                            onValueChange={(id) => {
                                // A title that was typed stays.
                                if (label === suggestion(lead)) setLabel(suggestion(id));
                                setLead(id);
                                setErrors({ ...errors, lead: undefined });
                            }}
                        >
                            {offered.map(({ id, brand_name }) => (
                                <SelectItem key={id} value={id}>
                                    {brand_name}
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                    {row?.onboarding && (
                        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-foreground-soft">
                            There is already a request.
                            <Badge variant={ONBOARDING[row.onboarding.status].variant}>
                                {ONBOARDING[row.onboarding.status].label}
                            </Badge>
                            <TextLink href={requestHref(row.onboarding.id)}>Open it</TextLink>
                        </p>
                    )}
                </div>
                <Field
                    id={`${prefix}-label`}
                    label="Title"
                    required
                    hint="Your client reads it at the top of the form. Say who is asking, because the form names you nowhere else."
                    error={errors.label}
                >
                    <Input
                        value={label}
                        autoComplete="off"
                        onChange={(event) => {
                            setLabel(event.target.value);
                            setErrors({ ...errors, label: undefined });
                        }}
                    />
                </Field>
                <EmailChoice
                    id={`${prefix}-email`}
                    label="Also send the link by email"
                    hint="You see the link in either case and can send it yourself."
                    value={email}
                    error={errors.email}
                    onChange={(next) => {
                        setEmail(next);
                        setErrors({ ...errors, email: undefined });
                    }}
                />
                <CheckboxField label="Email me when the answers arrive">
                    <Checkbox checked={notify} onCheckedChange={(on) => setNotify(on === true)} />
                </CheckboxField>
                <p className="text-sm text-foreground-muted">
                    The link opens once and works for {LINK_DAYS} days. Starting this does not change the stage of the{' '}
                    {words.one}.
                </p>
                <Status>{pending ? 'Starting…' : ''}</Status>
                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
                    <Button asChild variant="secondary">
                        <AppLink back href={back.href}>
                            {back.text}
                        </AppLink>
                    </Button>
                    <Button type="submit" pending={pending}>
                        Create the link
                    </Button>
                </div>
            </form>
        </div>
    );
}
