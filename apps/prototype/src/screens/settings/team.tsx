import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { UserPlus } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { showMessage } from '../../app/messages';
import { afterDraw } from '../../app/save';
import type { Experience, Role } from '../../app/view';
import { Panel } from '../shared/panel';
import { inviteError, isLastOwner, losesRights, ROLE_NAMES, ROLES, roleText } from './model';
import type { Invitation, Member, Team, TeamDesk } from './types';

const CONCEPT = 'Only in this concept. Nothing was sent or saved.';
/** A change of role that is asked about first. */
type Change = { of: Member; to: Role };
type Ending = { kind: 'member'; of: Member } | { kind: 'invitation'; of: Invitation };

/** Who works in the workspace. A concept: the first thing it says is what does not exist. */
export function TeamConcept({
    team,
    experience,
    workspace,
    manages,
    desk,
}: {
    team: Team;
    experience: Experience;
    workspace: string;
    /** In this concept only the owner changes the team. */
    manages: boolean;
    desk: TeamDesk;
}) {
    const [inviting, setInviting] = useState(false);
    const [ending, setEnding] = useState<Ending | null>(null);
    const ended = useRef(false);
    const [changing, setChanging] = useState<Change | null>(null);
    const asked = useRef('');
    const texts = roleText(experience);
    const change = ({ of, to }: Change) => {
        desk.change(of.id, to);
        showMessage({ kind: 'done', title: `${of.name} is now ${ROLE_NAMES[to].toLowerCase()}.`, text: CONCEPT });
    };
    return (
        <>
            <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 tabIndex={-1} className="outline-none">
                            Team
                        </h1>
                        <Badge variant="warning">Concept</Badge>
                    </div>
                    <p className="mt-1 text-foreground-soft">Who works in {workspace}, and what each person can do.</p>
                </div>
                {manages && (
                    <Button data-invite="" onClick={() => setInviting(true)}>
                        <UserPlus aria-hidden="true" />
                        Invite someone
                    </Button>
                )}
            </header>

            <aside
                aria-labelledby="team-concept"
                className="mb-6 rounded-lg border border-border-control border-dashed bg-surface px-5 py-4 sm:px-6"
            >
                <h2 id="team-concept" className="text-base">
                    WeavDash cannot do this yet
                </h2>
                <p className="mt-1 max-w-prose text-sm text-foreground-soft">
                    The five roles exist, and every request is checked against them. But nobody can be invited, given
                    another role or removed: today whoever makes a workspace is its owner and the only person in it. The
                    names below are invented, and the buttons change only this page.
                </p>
            </aside>

            <div className="flex flex-col gap-6">
                <Panel title="Members">
                    <ul>
                        {team.members.map((member) => {
                            const { id, name, email, role, you } = member;
                            const last = isLastOwner(team, id);
                            return (
                                <li
                                    key={id}
                                    className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle py-3 first:border-t-0"
                                >
                                    <div className="min-w-0 flex-1 basis-52 wrap-anywhere">
                                        <p className="font-semibold">
                                            {name}
                                            {you && <span className="font-normal text-foreground-muted"> (you)</span>}
                                        </p>
                                        <p className="text-sm text-foreground-muted">{email}</p>
                                    </div>
                                    {manages && !last ? (
                                        <>
                                            <div className="w-36">
                                                <Select
                                                    id={`role-${id}`}
                                                    aria-label={`Role of ${name}`}
                                                    value={role}
                                                    onValueChange={(next) => {
                                                        const wanted = { of: member, to: next as Role };
                                                        if (you || losesRights(experience, role, wanted.to)) {
                                                            asked.current = id;
                                                            // The list closes first.
                                                            afterDraw(() => setChanging(wanted));
                                                        } else change(wanted);
                                                    }}
                                                >
                                                    {ROLES.map((value) => (
                                                        <SelectItem key={value} value={value}>
                                                            {ROLE_NAMES[value]}
                                                        </SelectItem>
                                                    ))}
                                                </Select>
                                            </div>
                                            <Button
                                                variant="ghost"
                                                className="max-sm:-ml-4 sm:-mr-4"
                                                aria-label={`Remove ${name}`}
                                                onClick={() => setEnding({ kind: 'member', of: member })}
                                            >
                                                Remove
                                            </Button>
                                        </>
                                    ) : (
                                        <p className="text-sm">
                                            {ROLE_NAMES[role]}
                                            {manages && (
                                                <span className="text-foreground-muted">
                                                    . A workspace needs one owner.
                                                </span>
                                            )}
                                        </p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </Panel>
                {manages && (
                    <Panel title="Invitations">
                        {team.invitations.length ? (
                            <ul>
                                {team.invitations.map((invitation) => (
                                    <li
                                        key={invitation.id}
                                        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border-subtle py-2 first:border-t-0"
                                    >
                                        <p className="min-w-0 flex-1 basis-52 wrap-anywhere">{invitation.email}</p>
                                        <p className="text-sm">{ROLE_NAMES[invitation.role]}</p>
                                        <Button
                                            variant="ghost"
                                            className="max-sm:-ml-4 sm:-mr-4"
                                            aria-label={`Withdraw the invitation for ${invitation.email}`}
                                            onClick={() => setEnding({ kind: 'invitation', of: invitation })}
                                        >
                                            Withdraw
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-foreground-muted">Nobody is invited.</p>
                        )}
                    </Panel>
                )}
                <Panel title="What each role can do">
                    <p className="mb-2 max-w-prose text-sm text-foreground-muted">
                        This part is real: it is what WeavDash checks today.
                    </p>
                    <dl>
                        {ROLES.map((role) => (
                            <div
                                key={role}
                                className="grid gap-x-6 border-t border-border-subtle py-3 first:border-t-0 sm:grid-cols-[7rem_minmax(0,1fr)]"
                            >
                                <dt className="font-semibold">{ROLE_NAMES[role]}</dt>
                                <dd className="max-w-prose text-foreground-soft">{texts[role]}</dd>
                            </div>
                        ))}
                    </dl>
                </Panel>
            </div>

            <Dialog open={inviting} onOpenChange={setInviting}>
                <DialogContent onInteractOutside={(event) => event.preventDefault()}>
                    <InviteForm
                        team={team}
                        texts={texts}
                        onClose={() => setInviting(false)}
                        onInvite={(email, role) => {
                            desk.invite(email, role);
                            setInviting(false);
                            showMessage({ kind: 'done', title: `${email} is on the list.`, text: CONCEPT });
                        }}
                    />
                </DialogContent>
            </Dialog>
            <ConfirmDialog
                open={changing !== null}
                onOpenChange={(open) => !open && setChanging(null)}
                title={
                    changing?.of.you
                        ? `Change your own role to ${ROLE_NAMES[changing.to].toLowerCase()}?`
                        : `Change ${changing?.of.name ?? ''} to ${changing ? ROLE_NAMES[changing.to].toLowerCase() : ''}?`
                }
                description={
                    changing &&
                    `${changing.of.you ? 'You can' : `${changing.of.name} can`} do only this from then on: ${texts[changing.to]}${changing.of.you ? ' Only an owner can give you your role back.' : ''} This is a concept: nothing is saved.`
                }
                action="Change role"
                onConfirm={() => {
                    if (changing) change(changing);
                    return Promise.resolve();
                }}
                onCloseAutoFocus={(event) => {
                    // The dialog does not know the list that led here: it was still closing.
                    event.preventDefault();
                    (
                        document.getElementById(`role-${asked.current}`) ??
                        document.querySelector<HTMLElement>('#main h1')
                    )?.focus();
                }}
            />
            <ConfirmDialog
                open={ending !== null}
                onOpenChange={(open) => !open && setEnding(null)}
                title={
                    ending?.kind === 'member'
                        ? `Remove ${ending.of.name}?`
                        : `Withdraw the invitation for ${ending?.of.email ?? ''}?`
                }
                description={
                    ending?.kind === 'member'
                        ? `${ending.of.name} loses access to ${workspace} straight away, also where it is open now. Records stay in the workspace. To come back, ${ending.of.name} needs a new invitation. This is a concept: nobody is removed.`
                        : 'The link in the email stops working. This is a concept: no email was ever sent.'
                }
                action={ending?.kind === 'member' ? 'Remove member' : 'Withdraw invitation'}
                onConfirm={() => {
                    if (ending?.kind === 'member') desk.remove(ending.of.id);
                    else if (ending) desk.withdraw(ending.of.id);
                    ended.current = true;
                    showMessage({
                        kind: 'done',
                        title:
                            ending?.kind === 'member'
                                ? `${ending.of.name} is removed.`
                                : 'The invitation is withdrawn.',
                        text: CONCEPT,
                    });
                    return Promise.resolve();
                }}
                onCloseAutoFocus={(event) => {
                    if (!ended.current) return;
                    ended.current = false;
                    event.preventDefault();
                    document.querySelector<HTMLElement>('#main h1')?.focus();
                }}
            />
        </>
    );
}

function InviteForm({
    team,
    texts,
    onInvite,
    onClose,
}: {
    team: Team;
    texts: Record<Role, string>;
    onInvite: (email: string, role: Role) => void;
    onClose: () => void;
}) {
    const id = useId();
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<Role>('member');
    const [error, setError] = useState<string>();
    function submit(event: FormEvent) {
        event.preventDefault();
        const wrong = inviteError(team, email);
        setError(wrong);
        if (wrong) document.getElementById(id)?.focus();
        else onInvite(email.trim().toLowerCase(), role);
    }
    return (
        <form noValidate onSubmit={submit} className="flex min-h-0 flex-col gap-6">
            <DialogHeader>
                <DialogTitle>Invite someone</DialogTitle>
                <DialogDescription>A concept: no email is sent, whatever address you enter.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                <Field id={id} label="Email" required error={error}>
                    <Input
                        type="email"
                        autoComplete="off"
                        value={email}
                        onChange={(event) => {
                            setEmail(event.target.value);
                            setError(undefined);
                        }}
                    />
                </Field>
                <Field label="Role" hint={texts[role]}>
                    <Select value={role} onValueChange={(next) => setRole(next as Role)}>
                        {ROLES.map((value) => (
                            <SelectItem key={value} value={value}>
                                {ROLE_NAMES[value]}
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
            </DialogBody>
            <DialogFooter>
                <Button variant="secondary" onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit">Invite</Button>
            </DialogFooter>
        </form>
    );
}
