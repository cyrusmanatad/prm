import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { showMessage } from '../../app/messages';
import { notDone } from '../../app/use-areas';
import { More } from '../leads/parts';
import type { Outcome } from '../leads/types';
import { useWide } from '../leads/use-wide';
import { FreshLink } from '../onboarding/record';
import { FilterBar } from '../shared/filter-bar';
import { count, dayAndTime, shortDay } from '../shared/format';
import { PrototypeNote } from '../shared/panel';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import { LINK_FILTERS, linkState, type listLinks } from './model';
import { LINK_PAGE, type LeadLink } from './types';

const STATES = {
    active: { label: 'Active', variant: 'success' },
    expired: { label: 'Expired', variant: 'neutral' },
    revoked: { label: 'Revoked', variant: 'neutral' },
} as const;
const nameOf = ({ label }: LeadLink) => label || 'Link without a label';

/** Links that open a contact form, each with the leads that it brought in. */
export function LeadLinks({
    listing: { filter, rows, counts },
    words,
    now,
    shown,
    canWrite,
    fresh,
    formHref,
    onCreate,
    onRevoke,
    onFilter,
    onShow,
}: {
    listing: ReturnType<typeof listLinks>;
    words: Words;
    now: Date;
    shown: number;
    canWrite: boolean;
    /** The address of a new link, on the one occasion that the server sends it. */
    fresh?: { link: string; until: string };
    formHref: (id: string) => string;
    onCreate: (label: string) => Promise<Outcome<string>>;
    onRevoke: (id: string) => Promise<Outcome>;
    onFilter: (filter: string) => void;
    onShow: (shown: number) => void;
}) {
    const [revoking, setRevoking] = useState<LeadLink | null>(null);
    const revoked = useRef(false);
    const [ref, wide] = useWide(36);
    const open = filter === 'active' ? rows[0] : undefined;
    return (
        <div ref={ref} className="max-w-4xl">
            <p className="mb-5 max-w-prose text-foreground-soft">
                Each link opens a short contact form, and what someone sends becomes a {words.one} at once. Give each
                place its own link, and you see which one brings people in. They work without a public page, for 30
                days.
            </p>
            {fresh && (
                <FreshLink link={fresh.link} until={dayAndTime(new Date(fresh.until), now)} title="Your new lead link">
                    Anyone who has it can use it, as often as they like.
                </FreshLink>
            )}
            {canWrite && <Create onCreate={onCreate} />}
            <FilterBar
                label="Show"
                value={filter}
                options={Object.entries(LINK_FILTERS).map(([value, label]) => ({
                    value,
                    label,
                    count: counts[value as keyof typeof counts],
                }))}
                wide={wide}
                onChange={onFilter}
            />
            {rows.length ? (
                <div className="mt-4">
                    <ul className="rounded-lg border border-border bg-surface px-5">
                        {rows.slice(0, shown).map((link) => {
                            const state = linkState(link, now);
                            return (
                                <li
                                    key={link.id}
                                    className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border-subtle py-3 first:border-t-0"
                                >
                                    <div className="min-w-0 flex-1 basis-40">
                                        <p className="font-semibold wrap-anywhere">{nameOf(link)}</p>
                                        <p className="text-sm text-foreground-soft">
                                            {link.leads ? count(link.leads, words.one) : `No ${words.many} yet`}
                                            <span className="text-foreground-muted">
                                                {'. '}
                                                {state === 'revoked'
                                                    ? `Revoked ${shortDay(new Date(link.revoked_at!))}`
                                                    : `${state === 'active' ? 'Works until' : 'Ended'} ${shortDay(new Date(link.expires_at))}`}
                                            </span>
                                        </p>
                                    </div>
                                    {filter === 'all' && (
                                        <Badge variant={STATES[state].variant}>{STATES[state].label}</Badge>
                                    )}
                                    {canWrite && state === 'active' && (
                                        <Button
                                            variant="ghost"
                                            className="-mr-3"
                                            aria-label={`Revoke ${nameOf(link)}`}
                                            onClick={() => setRevoking(link)}
                                        >
                                            Revoke
                                        </Button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    <More total={rows.length} shown={shown} step={LINK_PAGE} onShow={onShow} />
                </div>
            ) : (
                <p className="mt-6 text-foreground-muted">
                    {counts.all === 0
                        ? 'There is no lead link yet.'
                        : `No link is ${LINK_FILTERS[filter].toLowerCase()} now.`}
                </p>
            )}
            {open && (
                <div className="mt-10">
                    <PrototypeNote title="Prototype: the other side">
                        <p className="mt-1 max-w-prose">Open the form behind “{nameOf(open)}” as a stranger does.</p>
                        <TextLink href={formHref(open.id)}>Open the contact form</TextLink>
                    </PrototypeNote>
                </div>
            )}
            <ConfirmDialog
                open={revoking !== null}
                onOpenChange={(next) => !next && setRevoking(null)}
                title={`Revoke “${revoking ? nameOf(revoking) : ''}”?`}
                description={`Everyone who has this link loses access to its contact form, wherever you shared it. It cannot be turned on again. ${words.Many} that already came in stay.`}
                action="Revoke link"
                onConfirm={async () => {
                    const outcome = await onRevoke(revoking!.id);
                    if (!outcome.ok) return notDone('The link was not revoked.', outcome);
                    revoked.current = true;
                    showMessage({ kind: 'done', title: `“${nameOf(revoking!)}” is revoked.` });
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    if (!revoked.current) return;
                    revoked.current = false;
                    event.preventDefault();
                    document.querySelector<HTMLElement>('#main h1')?.focus();
                }}
            />
        </div>
    );
}

function Create({ onCreate }: { onCreate: (label: string) => Promise<Outcome<string>> }) {
    const [label, setLabel] = useState('');
    const [problem, setProblem] = useState<string>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onCreate(label.trim());
        busy.current = false;
        setPending(false);
        if (outcome.ok) setLabel('');
        else setProblem('WeavDash did not answer. Your label is still here; try again.');
    }
    return (
        <form
            noValidate
            onSubmit={(event) => void submit(event)}
            className="mb-6 rounded-lg border border-border bg-surface p-5"
        >
            {problem && (
                <Notice kind="error" title="No link was made" className="mb-4">
                    <p>{problem}</p>
                </Notice>
            )}
            <div className="flex flex-wrap items-end gap-3">
                <Field
                    label="Where you will use it"
                    hint="Only you see this, such as “Card at the stand”."
                    className="flex-1 basis-60"
                >
                    <Input maxLength={80} value={label} onChange={(event) => setLabel(event.target.value)} />
                </Field>
                <Button type="submit" variant="secondary" pending={pending}>
                    <Plus aria-hidden="true" />
                    Make a lead link
                </Button>
            </div>
            <Status>{pending ? 'Making a link…' : ''}</Status>
        </form>
    );
}
