import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { ConfirmDialog, type ConfirmResult } from '@weavdash/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Stage, stages } from '@weavdash/ui/stage';
import { Check, ChevronDown, Ellipsis, Pencil, Plus } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AppLink } from '../../app/app-link';
import { showMessage } from '../../app/messages';
import { afterDraw } from '../../app/save';
import type { LeadActions } from '../../app/use-leads';
import { dayAndTime, money } from '../shared/format';
import { LaterMenu } from '../shared/later-menu';
import { TextLink } from '../shared/text-link';
import { Loop } from '../shared/thread';
import type { Words } from '../shared/words';
import { EditSheet } from './form';
import { History, ROW, Thread, THREAD } from './history';
import { hasDraft, LogForm } from './log-form';
import { aheadOf, historyOf, inDays, ONBOARDING, type Ahead } from './model';
import { MoveMenu } from './move-menu';
import type { LeadDetail, Outcome, Reminder } from './types';
import { WhenDialog, type WhenQuestion } from './when-dialog';

/** `lead` goes along in the address, so that the next page knows which one it is about. */
type Href = (page: string, about?: { lead: string }) => string;

const KEPT = 'It has onboarding history, so it is kept. To end the access, revoke the invitation in Onboarding.';

/** One relationship: who it is and where it stands, what comes next, and everything that happened. */
export function LeadRecord({
    lead,
    reminders,
    words,
    now,
    canWrite,
    canShare,
    actions,
    href,
    onDeleted,
}: {
    lead: LeadDetail;
    /** Those of this lead. */
    reminders: Reminder[];
    words: Words;
    now: Date;
    canWrite: boolean;
    /** Only owners and admins share with a Brand. */
    canShare: boolean;
    actions: LeadActions;
    href: Href;
    onDeleted: () => void;
}) {
    const [logging, setLogging] = useState(() => canWrite && hasDraft(lead.id));
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [question, setQuestion] = useState<WhenQuestion | null>(null);
    const [removing, setRemoving] = useState<Reminder | null>(null);
    const deleted = useRef(false);
    const logButton = useRef<HTMLButtonElement>(null);
    /** What opened a dialog about the next steps. Its row can be gone when the dialog closes. */
    const opener = useRef('');
    const details = useRef<HTMLHeadingElement>(null);
    const next = useRef<HTMLHeadingElement>(null);
    const ahead = aheadOf(lead, reminders, now);
    const history = historyOf(lead, reminders, now, href);

    /** The row of a finished reminder is gone, so the focus goes on to the heading of its part. */
    const afterRow = () =>
        afterDraw(() => {
            if (document.activeElement === document.body) next.current?.focus();
        });
    const returnFocus = (event: Event) => {
        event.preventDefault();
        (document.querySelector<HTMLElement>(opener.current) ?? next.current)?.focus();
    };
    const moreOf = (id: string) => `[data-ahead="${id}"] [data-more]`;
    const askNext = () => {
        opener.current = lead.next_action_due ? moreOf('next-action') : '[data-set="next-action"]';
        setQuestion({
            title: lead.next_action_due ? 'Change the next action' : 'Set the next action',
            description: `The day on which ${lead.brand_name} comes up on Home again.`,
            action: 'Save',
            due: lead.next_action_due ? new Date(lead.next_action_due) : null,
            // The dialog itself says what went wrong.
            onSave: async (due) => {
                const outcome = await actions.writeNext(lead.id, due);
                if (outcome.ok) showMessage({ kind: 'done', title: `Next action set for ${dayAndTime(due, now)}.` });
                return outcome;
            },
        });
    };
    const askReminder = (reminder?: Reminder) => {
        opener.current = reminder ? moreOf(reminder.id) : '[data-set="reminder"]';
        let version = reminder?.version ?? 0;
        setQuestion({
            title: reminder ? 'Edit the reminder' : 'Set a reminder',
            description: `For ${lead.brand_name}. It shows on Home when it is due.`,
            action: reminder ? 'Save' : 'Set reminder',
            text: reminder?.title ?? '',
            due: reminder ? new Date(reminder.due_at) : null,
            onSave: async (due, title) => {
                const outcome = await (reminder
                    ? actions.updateReminder(reminder.id, version, { title, due })
                    : actions.addReminder(lead.id, { title, due }));
                // The dialog asks to save again, which then means the latest version.
                if (reminder && !outcome.ok && outcome.problem === 'conflict')
                    version = actions.latestReminder(reminder.id)?.version ?? version;
                if (outcome.ok)
                    showMessage({ kind: 'done', title: `Reminder set for ${dayAndTime(due, now)}.`, text: title });
                return outcome;
            },
        });
    };
    const askRemove = (reminder: Reminder) => {
        opener.current = moreOf(reminder.id);
        setRemoving(reminder);
    };

    return (
        <>
            <Header
                lead={lead}
                onDetails={() => details.current?.focus()}
                stage={
                    canWrite ? (
                        <MoveMenu
                            name={lead.brand_name}
                            stage={lead.stage}
                            onMove={(stage) =>
                                void actions.move(
                                    lead.id,
                                    stage,
                                    () => () => document.querySelector<HTMLElement>('[data-stage]')?.focus(),
                                )
                            }
                        >
                            <Button
                                variant="secondary"
                                data-stage=""
                                aria-label={`Stage: ${stageLabel(lead)}. Change it`}
                                // The button would make its mark as small as an icon.
                                className="pr-3 [&_span_svg]:h-3 [&_span_svg]:w-7"
                            >
                                <Stage stage={lead.stage} className="font-semibold" />
                                <ChevronDown aria-hidden="true" />
                            </Button>
                        </MoveMenu>
                    ) : (
                        <Stage stage={lead.stage} className="min-h-control font-semibold" />
                    )
                }
                actions={
                    canWrite && (
                        <>
                            <Button variant="secondary" onClick={() => setEditing(true)}>
                                <Pencil aria-hidden="true" />
                                Edit
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" aria-label={`More for ${lead.brand_name}`}>
                                        <Ellipsis aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                        variant="danger"
                                        onSelect={() =>
                                            lead.onboarding
                                                ? showMessage({
                                                      kind: 'error',
                                                      title: `${lead.brand_name} cannot be deleted`,
                                                      text: KEPT,
                                                  })
                                                : setDeleting(true)
                                        }
                                    >
                                        Delete {words.one}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    )
                }
            />

            <div className="grid items-start gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="relative min-w-0 rounded-lg border border-border bg-surface">
                    <section aria-labelledby="next" className="relative">
                        <span
                            aria-hidden="true"
                            className={cn(
                                'absolute top-4 bottom-0 border-l-3 border-dotted border-border-field',
                                THREAD,
                            )}
                        />
                        <div className="flex min-h-control items-center pt-3 pr-4 pl-14 sm:pl-16 lg:pl-46">
                            <h2
                                id="next"
                                ref={next}
                                tabIndex={-1}
                                className="rounded-sm font-sans text-sm text-foreground-soft"
                            >
                                What comes next
                            </h2>
                        </div>
                        {ahead.length > 0 ? (
                            <ul>
                                {ahead.map((item) => (
                                    <Next
                                        key={item.id}
                                        item={item}
                                        now={now}
                                        canWrite={canWrite}
                                        name={lead.brand_name}
                                        onDone={(reminder) =>
                                            void actions.finishReminder(reminder, true).then(afterRow)
                                        }
                                        onMove={(days) =>
                                            void (item.reminder
                                                ? actions.moveReminder(item.reminder, inDays(now, days))
                                                : actions.setNext(lead.id, inDays(now, days)))
                                        }
                                        onEdit={() => (item.reminder ? askReminder(item.reminder) : askNext())}
                                        onRemove={() =>
                                            item.reminder
                                                ? askRemove(item.reminder)
                                                : void actions.setNext(lead.id, null).then(afterRow)
                                        }
                                    />
                                ))}
                            </ul>
                        ) : (
                            <p className="py-2 pr-4 pl-14 text-sm text-foreground-soft sm:pl-16 lg:pl-46">
                                Nothing is planned.
                                {canWrite && ' Set a day, so that this does not go quiet.'}
                            </p>
                        )}
                        {canWrite && (
                            <div className="flex flex-wrap gap-x-1 pb-3 pl-10 sm:pl-12 lg:pl-42">
                                <Button variant="ghost" data-set="reminder" onClick={() => askReminder()}>
                                    <Plus aria-hidden="true" />
                                    Set a reminder
                                </Button>
                                {!lead.next_action_due && (
                                    <Button variant="ghost" data-set="next-action" onClick={askNext}>
                                        <Plus aria-hidden="true" />
                                        Set the next action
                                    </Button>
                                )}
                            </div>
                        )}
                    </section>

                    <div className="relative">
                        <Thread />
                        <section
                            aria-label="Today"
                            className={cn(ROW, 'items-start border-y border-border bg-background/60 py-4')}
                        >
                            <span
                                aria-hidden="true"
                                className={cn('absolute inset-y-0 ml-px w-0.5 bg-progress', THREAD)}
                            />
                            <p className="hidden pt-1.5 text-right text-sm font-semibold lg:block">Now</p>
                            <Loop />
                            <div className="min-w-0">
                                {logging ? (
                                    <LogForm
                                        id={lead.id}
                                        name={lead.brand_name}
                                        onLog={(kind, text) => actions.log(lead.id, kind, text)}
                                        onClose={() => {
                                            flushSync(() => setLogging(false));
                                            logButton.current?.focus();
                                        }}
                                        onLogged={(kind) => {
                                            flushSync(() => setLogging(false));
                                            logButton.current?.focus();
                                            showMessage({
                                                kind: 'done',
                                                title: kind === 'reply' ? 'Reply logged.' : 'Logged.',
                                                text:
                                                    kind === 'reply'
                                                        ? 'The next action is cleared, and follow-ups are cancelled.'
                                                        : undefined,
                                            });
                                        }}
                                    />
                                ) : canWrite ? (
                                    <Button ref={logButton} onClick={() => setLogging(true)}>
                                        Log activity
                                    </Button>
                                ) : (
                                    <p className="pt-1 text-sm text-foreground-soft">Where it stands today.</p>
                                )}
                            </div>
                        </section>
                        <History
                            {...history}
                            now={now}
                            onReopen={
                                canWrite
                                    ? (reminder) => void actions.finishReminder(reminder, false).then(afterRow)
                                    : undefined
                            }
                        />
                    </div>
                </div>
                <Side {...{ lead, words, now, canWrite, canShare, href }} headingRef={details} />
            </div>

            <EditSheet
                lead={lead}
                words={words}
                open={editing}
                onOpenChange={setEditing}
                onSave={(version, input) => actions.update(lead.id, version, input)}
                onSaved={() => showMessage({ kind: 'done', title: 'Changes saved.' })}
            />
            <WhenDialog
                question={question}
                now={now}
                onClose={() => setQuestion(null)}
                onCloseAutoFocus={returnFocus}
            />
            <ConfirmDialog
                open={deleting}
                onOpenChange={setDeleting}
                title={`Delete ${lead.brand_name}?`}
                description={deletion(lead, words)}
                action={`Delete ${words.one}`}
                onConfirm={async () => {
                    const outcome = await actions.remove(lead.id);
                    if (!outcome.ok) return notDone(outcome);
                    deleted.current = true;
                    onDeleted();
                    return undefined;
                }}
                onCloseAutoFocus={(event) => {
                    if (!deleted.current) return;
                    event.preventDefault();
                }}
            />
            <ConfirmDialog
                open={removing !== null}
                onOpenChange={(open) => !open && setRemoving(null)}
                title={`Delete the reminder “${removing?.title ?? ''}”?`}
                description="It is deleted for everyone in the workspace. This cannot be undone."
                action="Delete reminder"
                onConfirm={async () => {
                    const latest = reminders.find(({ id }) => id === removing?.id);
                    if (!latest) return undefined;
                    const outcome = await actions.removeReminder(latest);
                    if (!outcome.ok) return notDone(outcome);
                    showMessage({ kind: 'done', title: 'Reminder deleted.' });
                    return undefined;
                }}
                onCloseAutoFocus={returnFocus}
            />
        </>
    );
}

/** What goes with a lead. Gap: its detail does not say whether it has follow-up drafts, so the text says "any". */
function deletion({ sharing }: LeadDetail, { one }: Words) {
    const brands = sharing.map(({ brand_name }) => brand_name);
    return [
        `The ${one}, its history, its reminders and any follow-up drafts are deleted for everyone in the workspace.`,
        brands.length > 0 && `${new Intl.ListFormat('en-GB').format(brands)} can no longer see it.`,
        'Contacts stay. This cannot be undone.',
    ]
        .filter(Boolean)
        .join(' ');
}

/** Why nothing was deleted, for the dialog that asked. After a conflict the latest version must be seen first. */
function notDone(outcome: Extract<Outcome, { ok: false }>): ConfirmResult {
    if (outcome.problem === 'refused') return { message: outcome.message };
    return outcome.problem === 'conflict'
        ? { message: 'Not deleted. Someone else changed it first. Check the latest version.', final: true }
        : { message: 'Not deleted. WeavDash did not answer.' };
}

const stageLabel = ({ stage }: LeadDetail) => stages.find(({ value }) => value === stage)?.label;

function Header({
    lead,
    stage,
    actions,
    onDetails,
}: {
    lead: LeadDetail;
    stage: ReactNode;
    actions: ReactNode;
    onDetails: () => void;
}) {
    return (
        <header className="mb-6 md:mb-8">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-full sm:basis-72">
                    <h1 tabIndex={-1} className="wrap-anywhere outline-none md:text-2xl">
                        {lead.brand_name}
                    </h1>
                    {(lead.contact_name ?? lead.contact_email) && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-foreground-soft">
                            {lead.contact_name}
                            {lead.contact_email && <Mail address={lead.contact_email} />}
                        </p>
                    )}
                </div>
                <div className="-ml-4 flex flex-wrap items-center gap-1 max-sm:order-1 sm:ml-0">
                    {/* The details stand below the thread there, which can be long. */}
                    <Button variant="ghost" onClick={onDetails} className="xl:hidden">
                        Notes and onboarding
                    </Button>
                    {actions}
                </div>
                <div className="flex basis-full flex-wrap items-center gap-x-4 gap-y-2">
                    {stage}
                    <p className="text-lg font-semibold tabular-nums">
                        {lead.value_minor === '0' ? (
                            <span className="text-sm font-normal text-foreground-muted">No value yet</span>
                        ) : (
                            money({ currency: lead.currency, amount_minor: lead.value_minor })
                        )}
                    </p>
                </div>
            </div>
        </header>
    );
}

function Mail({ address }: { address: string }) {
    return (
        <a
            href={`mailto:${address}`}
            className="inline-flex min-h-control items-center rounded-sm text-sm font-semibold wrap-anywhere text-primary underline underline-offset-4 hover:text-primary-hover"
        >
            {address}
        </a>
    );
}

function Next({
    item,
    name,
    now,
    canWrite,
    onDone,
    onMove,
    onEdit,
    onRemove,
}: {
    item: Ahead;
    name: string;
    now: Date;
    canWrite: boolean;
    onDone: (reminder: Reminder) => void;
    onMove: (days: number) => void;
    onEdit: () => void;
    onRemove: () => void;
}) {
    const { title, when, late, reminder } = item;
    const colour = late ? 'font-semibold text-danger' : 'text-foreground-soft';
    return (
        <li data-ahead={item.id} className={cn(ROW, 'items-center py-2')}>
            <p className={cn('hidden text-right text-sm lg:block', colour)}>{when}</p>
            <span aria-hidden="true" className="relative grid h-7 w-7 place-items-center bg-surface">
                <span
                    className={cn(
                        'size-3.5 rounded-full border-2',
                        late ? 'border-danger bg-danger' : 'border-border-field',
                    )}
                />
            </span>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1 basis-40">
                    <p className="font-semibold wrap-anywhere">{title}</p>
                    <p className={cn('text-sm lg:hidden', colour)}>{when}</p>
                </div>
                {canWrite && (
                    <div className="flex flex-wrap items-center gap-1">
                        {reminder && (
                            <Button
                                variant="secondary"
                                aria-label={`Mark done: ${title}`}
                                onClick={() => onDone(reminder)}
                            >
                                <Check aria-hidden="true" />
                                Mark done
                            </Button>
                        )}
                        <LaterMenu what={reminder ? `“${title}”` : `Next action of ${name}`} now={now} onMove={onMove}>
                            <DropdownMenuItem onSelect={onEdit}>
                                {reminder ? 'Edit the reminder' : 'Choose a day'}
                            </DropdownMenuItem>
                            <DropdownMenuItem variant={reminder ? 'danger' : 'default'} onSelect={onRemove}>
                                {reminder ? 'Delete the reminder' : 'Clear the next action'}
                            </DropdownMenuItem>
                        </LaterMenu>
                    </div>
                )}
            </div>
        </li>
    );
}

/** What belongs to the relationship and changes rarely. */
function Side({
    lead,
    words,
    now,
    canWrite,
    canShare,
    href,
    headingRef,
}: {
    lead: LeadDetail;
    words: Words;
    now: Date;
    canWrite: boolean;
    canShare: boolean;
    href: Href;
    headingRef: React.Ref<HTMLHeadingElement>;
}) {
    const { onboarding } = lead;
    return (
        <aside
            aria-label="Notes and onboarding"
            className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
        >
            <SidePart title="Private notes" headingRef={headingRef}>
                {lead.notes ? (
                    <p className="text-sm wrap-anywhere whitespace-pre-line">{lead.notes}</p>
                ) : (
                    <Quiet>None. Only your workspace would read them.</Quiet>
                )}
            </SidePart>
            <SidePart title="Contacts">
                {lead.linked.length ? (
                    <ul>
                        {lead.linked.map(({ id, name }) => (
                            <li key={id}>
                                <TextLink href={href(`contacts/${id}`)}>{name}</TextLink>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Quiet>No contact is linked.</Quiet>
                )}
            </SidePart>
            <SidePart title="Onboarding">
                {onboarding ? (
                    <div className="flex flex-col items-start">
                        <Badge variant={ONBOARDING[onboarding.status].variant}>
                            {ONBOARDING[onboarding.status].label}
                        </Badge>
                        <TextLink href={href(`onboarding/${onboarding.id}`)}>
                            {onboarding.status === 'submitted' && canWrite ? 'Review the answers' : 'Open onboarding'}
                        </TextLink>
                    </div>
                ) : (
                    <>
                        <Quiet>Not started.</Quiet>
                        {canWrite && (
                            <TextLink href={href('onboarding/new', { lead: lead.id })}>Start onboarding</TextLink>
                        )}
                    </>
                )}
            </SidePart>
            <SidePart title="Shared with Brands">
                {lead.sharing.length ? (
                    <ul className="flex flex-col gap-2 text-sm">
                        {lead.sharing.map(({ brand_name, registered_at, paused, campaign }) => (
                            <li key={brand_name}>
                                <span className="font-semibold">{brand_name}</span>
                                <span className="block text-foreground-soft">
                                    Since {dayAndTime(new Date(registered_at), now).split(',')[0]}
                                </span>
                                {campaign && <span className="block">Campaign: {campaign.title}</span>}
                                <span className="block text-foreground-muted">
                                    {paused
                                        ? 'The partnership is paused, so it sees nothing now.'
                                        : 'Sees the stage as it changes, the name you shared, and a summary and the contact if you chose that. Value, notes and history stay private.'}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Quiet>Not shared. No Brand sees this {words.one}.</Quiet>
                )}
                {canShare && (
                    <TextLink href={href('brands', { lead: lead.id })}>
                        {lead.sharing.length ? 'Manage sharing' : 'Share with a Brand'}
                    </TextLink>
                )}
            </SidePart>
        </aside>
    );
}

const Quiet = ({ children }: { children: ReactNode }) => <p className="text-sm text-foreground-muted">{children}</p>;

export function SidePart({
    title,
    headingRef,
    children,
}: {
    title: string;
    headingRef?: React.Ref<HTMLHeadingElement>;
    children: ReactNode;
}) {
    const id = useId();
    return (
        <section aria-labelledby={id} className="min-w-0 border-t border-border pt-3">
            <h2
                id={id}
                ref={headingRef}
                tabIndex={headingRef ? -1 : undefined}
                className="mb-1.5 rounded-sm font-sans text-sm font-semibold text-foreground-soft"
            >
                {title}
            </h2>
            {children}
        </section>
    );
}

/** The way back to the list as it was left. The bar at the top has one too, but not on a phone. */
export function BackToList({ href, label }: { href: string; label: string }) {
    return (
        <AppLink
            back
            href={href}
            className="-mt-3 mb-1 inline-flex min-h-control items-center rounded-sm text-sm font-semibold text-foreground-soft hover:text-primary md:hidden"
        >
            <span aria-hidden="true" className="mr-1.5">
                ←
            </span>
            {label}
        </AppLink>
    );
}
