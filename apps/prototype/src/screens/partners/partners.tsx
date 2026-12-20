import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { AppLink } from '../../app/app-link';
import { afterDraw } from '../../app/save';
import { More, ROW_LINK } from '../leads/parts';
import { PAGE_SIZE } from '../leads/types';
import { DataTable } from '../shared/data-table';
import { count, dayName, fullDate } from '../shared/format';
import type { Desk } from '../programme/desk';
import { ACTIVE, listRoster, onDay, ROSTER_SORTS, rosterOf, type RosterRow, type RosterSort } from '../programme/model';
import { focusOn, notDone, PageHead, Quiet, SaveState, Section, useSave } from '../programme/parts';
import type { Invitation, JoinLink } from '../programme/types';

type Line = RosterRow & { href: string; now: Date };
const None = ({ children = 'None' }: { children?: string }) => (
    <span className="hidden text-foreground-muted @3xl:inline">{children}</span>
);
const COLUMNS: ColumnDef<Line, unknown>[] = [
    {
        id: 'name',
        header: 'Partner',
        cell: ({ row: { original } }) => (
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <AppLink href={original.href} className={ROW_LINK}>
                    {original.creator_name}
                </AppLink>
                {original.paused && <Badge variant="warning">Suspended</Badge>}
                {original.professional && <Badge>Professional</Badge>}
            </span>
        ),
    },
    {
        id: 'leads',
        header: 'Leads',
        meta: { className: 'tabular-nums @3xl:w-44', namesItself: true },
        cell: ({ row: { original } }) =>
            original.leads_total ? (
                <>
                    {original.leads_total}
                    <span className="@3xl:hidden"> {original.leads_total === 1 ? 'lead' : 'leads'}</span>
                    {original.leads_30d ? (
                        <span className="text-foreground-soft">
                            , {original.leads_30d} <span className="@3xl:hidden">new </span>in 30 days
                        </span>
                    ) : null}
                </>
            ) : (
                <None>{original.paused ? 'Not shown' : 'None yet'}</None>
            ),
    },
    {
        id: 'active',
        header: 'Last active',
        meta: { className: 'text-foreground-soft @3xl:w-64', namesItself: true },
        cell: ({ row: { original } }) =>
            original.last_active ? (
                `${ACTIVE[original.last_active.kind]} ${onDay(original.last_active.at, original.now)}`
            ) : (
                <None>{original.paused ? 'Not shown' : 'Not yet'}</None>
            ),
    },
    {
        id: 'since',
        header: 'Partner since',
        meta: { className: 'text-foreground-soft @3xl:w-44', namesItself: true },
        cell: ({ row: { original } }) => (
            <>
                <span className="text-foreground-muted @3xl:hidden">Since </span>
                {fullDate(new Date(original.accepted_at))}
            </>
        ),
    },
];

/** The creators who work with a Brand, and who was asked to. */
export function Partners({
    desk,
    brand,
    q,
    order,
    onChange,
}: {
    desk: Desk;
    brand: string;
    q: string;
    order: RosterSort;
    onChange: (next: { q?: string; order?: RosterSort }) => void;
}) {
    const { programme, act, now, href } = desk;
    const [shown, setShown] = useState(PAGE_SIZE);
    const roster = rosterOf(programme, brand, now);
    const rows = listRoster(roster, { q, order });
    const open = programme.invitations.filter(({ status }) => status === 'pending').length;
    return (
        <>
            <PageHead
                title="Partners"
                action={
                    act &&
                    roster.length > 0 && (
                        <Button asChild variant="secondary">
                            <AppLink href={href('partners/new')}>
                                <Plus aria-hidden="true" />
                                Invite a partner
                            </AppLink>
                        </Button>
                    )
                }
            >
                {roster.length > 0 &&
                    `${count(roster.length, 'partner')}${act && open > 0 ? `, and ${count(open, 'invitation')} not accepted yet` : ''}.`}
            </PageHead>
            {roster.length ? (
                <>
                    <div className="mb-4 flex flex-wrap gap-2">
                        <Input
                            type="search"
                            aria-label="Find a partner"
                            placeholder="Find a partner"
                            autoComplete="off"
                            className="w-full sm:w-64"
                            value={q}
                            onChange={(event) => onChange({ q: event.target.value })}
                        />
                        <Select
                            aria-label="Order"
                            className="w-auto"
                            value={order}
                            onValueChange={(value) => onChange({ order: value as RosterSort })}
                        >
                            {Object.entries(ROSTER_SORTS).map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                    {label}
                                </SelectItem>
                            ))}
                        </Select>
                    </div>
                    <Status>{q ? `${count(rows.length, 'partner')} found` : ''}</Status>
                    {rows.length ? (
                        <>
                            <DataTable
                                label="Partners"
                                columns={COLUMNS}
                                rows={rows
                                    .slice(0, shown)
                                    .map((row) => ({ ...row, now, href: href(`partners/${row.id}`) }))}
                            />
                            <More total={rows.length} shown={shown} onShow={setShown} />
                        </>
                    ) : (
                        <div className="rounded-lg border border-border bg-surface">
                            <PageState
                                kind="empty"
                                title="No partner matches"
                                actions={
                                    <Button
                                        variant="secondary"
                                        onClick={() => {
                                            onChange({ q: '' });
                                            document.querySelector<HTMLElement>('#main h1')?.focus();
                                        }}
                                    >
                                        Show all partners
                                    </Button>
                                }
                            >
                                No name contains “{q}”.
                            </PageState>
                        </div>
                    )}
                </>
            ) : (
                <div className="rounded-lg border border-border bg-surface">
                    <PageState
                        kind="empty"
                        title="No partner yet"
                        actions={
                            act && (
                                <Button asChild>
                                    <AppLink href={href('partners/new')}>Invite your first partner</AppLink>
                                </Button>
                            )
                        }
                    >
                        {act
                            ? 'Invite a creator who already speaks for you. What they share with you collects here.'
                            : 'An owner or admin invites the partners. They appear here.'}
                    </PageState>
                </div>
            )}
            {/* Laravel sends invitations to owners and admins only. */}
            {act && programme.invitations.length > 0 && <Invitations desk={desk} />}
        </>
    );
}

const INVITATION = {
    pending: { label: 'Not accepted yet', variant: 'warning' },
    accepted: { label: 'Accepted', variant: 'success' },
    revoked: { label: 'Taken back', variant: 'neutral' },
    expired: { label: 'Expired', variant: 'neutral' },
} as const;
const EMAIL = { queued: 'Email is being sent', sent: 'Sent by email', failed: 'The email could not be delivered' };

function Invitations({ desk }: { desk: Desk }) {
    const { programme, act, now } = desk;
    const [asking, setAsking] = useState(false);
    /** Stays while the question closes, so that its text does not change. */
    const [asked, setAsked] = useState<Invitation | null>(null);
    const [old, setOld] = useState(false);
    const open = programme.invitations.filter(({ status }) => status === 'pending');
    const rows = old ? programme.invitations : open;
    const hidden = programme.invitations.length - open.length;
    return (
        <Section title="Invitations" id="invitations" className="mt-10">
            {rows.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                    {rows.map((row) => (
                        <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6">
                            <div className="min-w-0 flex-1 basis-64">
                                <p className="font-semibold wrap-anywhere">{row.recipient_email}</p>
                                <p className="text-sm text-foreground-soft">
                                    Invited {onDay(row.created_at, now)}.{' '}
                                    {row.status === 'pending' &&
                                        `${row.email_state ? EMAIL[row.email_state] : 'You pass the link on yourself'}. Valid until ${dayName(new Date(row.expires_at), now).replace(/^(Today|Tomorrow)$/, (day) => day.toLowerCase())}.`}
                                </p>
                            </div>
                            <Badge variant={INVITATION[row.status].variant}>{INVITATION[row.status].label}</Badge>
                            {row.status === 'pending' && (
                                <Button
                                    variant="ghost"
                                    aria-label={`Take back the invitation for ${row.recipient_email}`}
                                    onClick={() => {
                                        setAsked(row);
                                        setAsking(true);
                                    }}
                                >
                                    Take back
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {!rows.length && <Quiet>Every invitation is answered.</Quiet>}
            {hidden > 0 && (
                <Button variant="ghost" className="mt-2 -ml-4" aria-expanded={old} onClick={() => setOld(!old)}>
                    {old ? 'Hide' : 'Show'} {count(hidden, 'closed invitation')}
                </Button>
            )}
            <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={`Take back the invitation for ${asked?.recipient_email ?? ''}?`}
                description="The link in it stops working at once. You can send a new invitation later."
                action="Take back invitation"
                onConfirm={async () => {
                    const outcome = await act!.revokeInvitation(asked!.id);
                    if (outcome.ok) desk.say(`The invitation for ${asked!.recipient_email} no longer works.`);
                    return notDone(outcome, 'Not taken back');
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    const button = [...document.querySelectorAll<HTMLElement>('[aria-label^="Take back the"]')].find(
                        (element) => element.ariaLabel?.endsWith(asked?.recipient_email ?? '—'),
                    );
                    if (button) button.focus();
                    else focusOn('invitations');
                }}
            />
        </Section>
    );
}

const EMAIL_FORM = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One person by email, or a link for everyone. */
export function InvitePartner({ desk }: { desk: Desk }) {
    const { act, programme, href } = desk;
    const [email, setEmail] = useState('');
    const [sends, setSends] = useState(true);
    const [error, setError] = useState('');
    const [made, setMade] = useState<{ url: string; email: string; sends: boolean } | null>(null);
    const save = useSave();
    return (
        <div className="max-w-xl">
            <h1 tabIndex={-1} className="outline-none">
                Invite a partner
            </h1>
            <p className="mt-1 text-foreground-soft">
                Partners choose which of their leads they share with you. You never see their private notes.
            </p>
            <Section title="One person" className="mt-6">
                <form
                    noValidate
                    className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!EMAIL_FORM.test(email.trim())) {
                            setError('Enter an email address, such as name@studio.example.');
                            focusOn('invite-email');
                            return;
                        }
                        void save.run(
                            () => act!.invite(email, sends),
                            ({ url }) => {
                                setMade({ url, email: email.trim(), sends });
                                setEmail('');
                                afterDraw(() => focusOn('invite-link'));
                            },
                        );
                    }}
                >
                    <SaveState {...save} />
                    {made && (
                        <div className="rounded-md bg-sunken/70 p-4">
                            <Field
                                id="invite-link"
                                label={`Link for ${made.email}`}
                                hint={`${made.sends ? 'It is on its way by email. ' : ''}The link works for seven days, and you see it only now.`}
                            >
                                <Input readOnly value={made.url} onFocus={(event) => event.target.select()} />
                            </Field>
                            <Copy text={made.url} what="link" desk={desk} />
                        </div>
                    )}
                    <Field id="invite-email" label="Email" required error={error}>
                        <Input
                            type="email"
                            autoComplete="off"
                            value={email}
                            onChange={(event) => {
                                setEmail(event.target.value);
                                setError('');
                            }}
                        />
                    </Field>
                    <CheckboxField label="Send it by email" hint="Otherwise you copy the link and pass it on yourself.">
                        <Checkbox checked={sends} onCheckedChange={(value) => setSends(value === true)} />
                    </CheckboxField>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
                        <Button asChild variant="secondary">
                            <AppLink back href={href('partners')}>
                                {made ? 'Back to Partners' : 'Cancel'}
                            </AppLink>
                        </Button>
                        <Button type="submit" pending={save.pending}>
                            {made ? 'Invite another' : 'Invite'}
                        </Button>
                    </div>
                </form>
            </Section>
            <JoinLinkPart link={programme.joinLink} desk={desk} />
        </div>
    );
}

function Copy({ text, what, desk }: { text: string; what: string; desk: Desk }) {
    return (
        <Button
            variant="secondary"
            className="mt-3"
            onClick={() =>
                void navigator.clipboard.writeText(text).then(
                    () => desk.say(`The ${what} is copied.`),
                    () =>
                        desk.warn(
                            `The ${what} is not copied`,
                            'This browser does not allow it. Select the text and copy it.',
                        ),
                )
            }
        >
            Copy {what}
        </Button>
    );
}

function JoinLinkPart({ link, desk }: { link: JoinLink | null; desk: Desk }) {
    const { act } = desk;
    const save = useSave();
    const [asking, setAsking] = useState(false);
    const [what, setWhat] = useState<'replace' | 'off'>('off');
    const ask = (next: typeof what) => {
        setWhat(next);
        setAsking(true);
    };
    const title = 'join-link';
    const create = () =>
        void save.run(
            () => act!.renewJoinLink(),
            () => {
                desk.say('The sign-up link works now.');
                afterDraw(() => focusOn(title));
            },
        );
    return (
        <Section title="A link for everyone" id={title} className="mt-8">
            <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
                <p className="text-sm text-foreground-soft">
                    Whoever has this link or code becomes your partner at once, without asking you. Share it only where
                    you want that.
                </p>
                <div className="mt-4 flex flex-col gap-4 empty:hidden">
                    {save.problem && (
                        <Notice kind={save.problem.kind} title={save.problem.title}>
                            <p>{save.problem.text}</p>
                        </Notice>
                    )}
                </div>
                {link ? (
                    <>
                        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
                            <div>
                                <Field label="Sign-up link">
                                    <Input readOnly value={link.url} onFocus={(event) => event.target.select()} />
                                </Field>
                                <Copy text={link.url} what="sign-up link" desk={desk} />
                            </div>
                            <div>
                                <Field label="Code">
                                    <Input readOnly value={link.code} onFocus={(event) => event.target.select()} />
                                </Field>
                                <Copy text={link.code} what="code" desk={desk} />
                            </div>
                        </div>
                        <div className="mt-5 flex flex-wrap border-t border-border pt-3">
                            <Button
                                variant="ghost"
                                className="-ml-4"
                                data-link="replace"
                                onClick={() => ask('replace')}
                            >
                                Replace it
                            </Button>
                            <Button variant="ghost" data-link="off" onClick={() => ask('off')}>
                                Turn it off
                            </Button>
                        </div>
                    </>
                ) : (
                    <Button variant="secondary" pending={save.pending} onClick={create}>
                        Create a sign-up link
                    </Button>
                )}
            </div>
            <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={what === 'off' ? 'Turn the sign-up link off?' : 'Replace the sign-up link?'}
                description={`The link and the code you shared so far stop working at once${
                    what === 'off' ? '' : ', and you get new ones'
                }. Partners who joined with them stay.`}
                action={what === 'off' ? 'Turn off' : 'Replace link'}
                onConfirm={async () => {
                    const outcome = await (what === 'off' ? act!.disableJoinLink() : act!.renewJoinLink());
                    if (outcome.ok)
                        desk.say(
                            what === 'off' ? 'The sign-up link is off.' : 'The old link is off. This is the new one.',
                        );
                    return notDone(outcome, 'Nothing has changed');
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    (
                        document.querySelector<HTMLElement>(`[data-link="${what}"]`) ?? document.getElementById(title)
                    )?.focus();
                }}
            />
        </Section>
    );
}
