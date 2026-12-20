import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { AppLink } from '../../app/app-link';
import { Check, Download, FileText, Minus } from 'lucide-react';
import { useState } from 'react';
import { count, fullDate, opening } from '../shared/format';
import { TextLink } from '../shared/text-link';
import type { Desk } from '../programme/desk';
import {
    contractOf,
    CONTRACT_STATES,
    currentSubmission,
    fileSize,
    isComplete,
    needsReview,
    onDay,
    PAYOUT_KINDS,
    payoutText,
    stepsOf,
} from '../programme/model';
import {
    AskDialog,
    Choices,
    EmptyRow,
    Facts,
    notDone,
    PageHead,
    Quiet,
    REASON_HINT,
    Row,
    Rows,
    Section,
    tooLong,
} from '../programme/parts';
import type { FormerPartner, Setup, Submission } from '../programme/types';

type Show = 'review' | 'progress' | 'done' | 'all' | 'ended';

/** Partners whose contract or payout change waits for the Brand, then everyone else with how far they are. */
export function SetupReviews({
    desk,
    brand,
    show,
    onShow,
}: {
    desk: Desk;
    brand: string;
    show: Show;
    onShow: (show: Show) => void;
}) {
    const { programme, now, href } = desk;
    const setupsOf = (partners: FormerPartner[]) =>
        partners
            .filter((row) => row.brand_id === brand)
            .flatMap((partner) => {
                const setup = programme.setups.find(({ partnership_id }) => partnership_id === partner.id);
                return setup ? [{ partner, setup }] : [];
            })
            .sort((a, b) => a.partner.creator_name.localeCompare(b.partner.creator_name));
    const all = setupsOf(programme.partnerships);
    const groups = {
        review: all.filter(({ setup }) => needsReview(setup)),
        progress: all.filter(({ setup }) => !needsReview(setup) && !isComplete(setup)),
        done: all.filter(({ setup }) => isComplete(setup)),
        all,
        // Only those who left something: the details as last shared, or a signed contract.
        ended: setupsOf(programme.former).filter(({ setup }) => setup.details || setup.submissions.length),
    };
    const rows = groups[show];
    const waiting = groups.review.length;
    return (
        <>
            <PageHead
                title="Setup reviews"
                action={
                    <Button asChild variant="secondary">
                        <AppLink href={href('setup-reviews/templates')}>Contract templates</AppLink>
                    </Button>
                }
            >
                {waiting
                    ? `${opening(waiting)} ${waiting === 1 ? 'partner waits' : 'partners wait'} for you.`
                    : 'No contract or payout change waits for you.'}{' '}
                {groups.done.length} of {count(all.length, 'partner')} {groups.done.length === 1 ? 'is' : 'are'} set up.
            </PageHead>
            {all.length + groups.ended.length > 0 && (
                <Choices
                    label="Which partners"
                    value={show}
                    onChange={onShow}
                    options={[
                        { value: 'review', label: 'To check', count: waiting },
                        { value: 'progress', label: 'Not finished', count: groups.progress.length },
                        { value: 'done', label: 'Set up', count: groups.done.length },
                        { value: 'all', label: 'All', count: all.length },
                        { value: 'ended', label: 'Ended', count: groups.ended.length },
                    ]}
                />
            )}
            {rows.length ? (
                <Rows label="Partners">
                    {rows.map(({ partner, setup }) => (
                        <Row
                            key={partner.id}
                            id={partner.id}
                            href={href(`setup-reviews/${partner.id}`)}
                            name={partner.creator_name}
                            detail={
                                show === 'ended' ? keptText(setup) : (reviewText(setup, now) ?? <Steps setup={setup} />)
                            }
                            state={
                                show === 'ended' ? (
                                    <Badge>Ended</Badge>
                                ) : needsReview(setup) ? (
                                    <Badge variant="warning">To check</Badge>
                                ) : (
                                    isComplete(setup) && <Badge variant="success">Set up</Badge>
                                )
                            }
                        />
                    ))}
                </Rows>
            ) : (
                <EmptyRow>
                    {show === 'ended'
                        ? 'When a partnership ends, the signed contracts and details that you keep appear here.'
                        : !all.length
                          ? 'Partners appear here as soon as they join.'
                          : show === 'review'
                            ? 'Nothing to check now. Signed contracts and payout changes appear here.'
                            : 'No partner is in this state.'}
                </EmptyRow>
            )}
        </>
    );
}

function reviewText(setup: Setup, now: Date) {
    const contract =
        contractOf(setup) === 'submitted' &&
        `Sent a signed contract ${onDay(currentSubmission(setup)!.created_at, now)}`;
    const payout = setup.payout_change && `Changed the payout method ${onDay(setup.payout_change.changed_at, now)}`;
    return [contract, payout].filter(Boolean).join('. ') || null;
}

const keptText = ({ details, submissions }: Setup) =>
    `You keep ${[details && 'the details as last shared', submissions.length && 'the signed contracts'].filter(Boolean).join(' and ')}`;

/** The three steps in words, each with a sign. */
export function Steps({ setup }: { setup: Setup }) {
    const steps = stepsOf(setup);
    const names: [boolean, string][] = [
        [steps.details, 'Details'],
        [steps.payout, 'Payout method'],
        [steps.contract, 'Contract'],
    ];
    return (
        <span className="flex flex-wrap gap-x-4">
            {names.map(([done, name]) => (
                <span key={name} className="inline-flex items-center gap-1">
                    {done ? (
                        <Check aria-hidden="true" className="size-3.5 text-success" />
                    ) : (
                        <Minus aria-hidden="true" className="size-3.5 text-foreground-muted" />
                    )}
                    {name}
                    <span className={done ? 'sr-only' : 'text-foreground-muted'}>{done ? ' done' : ' missing'}</span>
                </span>
            ))}
        </span>
    );
}

export function SetupReview({ partner, setup, desk }: { partner: FormerPartner; setup: Setup; desk: Desk }) {
    const ended = !desk.programme.partnerships.some(({ id }) => id === partner.id);
    return (
        <>
            <PageHead title={partner.creator_name}>
                {ended ? (
                    'This partnership has ended. You keep the signed contracts and the details as last shared.'
                ) : (
                    <span className="flex flex-wrap items-center gap-x-4">
                        <span>Setup of this partner</span>
                        <TextLink href={desk.href(`partners/${partner.id}`)}>Open the partner record</TextLink>
                    </span>
                )}
            </PageHead>
            <SetupParts {...{ partner, setup, desk, ended }} />
        </>
    );
}

/** What a partner sent, and what the Brand decides about it. The same on its own page and on the partner record. */
export function SetupParts({
    partner,
    setup,
    desk,
    level = 'h2',
    ended = false,
}: {
    partner: FormerPartner;
    setup: Setup;
    desk: Desk;
    level?: 'h2' | 'h3';
    /** The partnership is over: what is here can only be read. */
    ended?: boolean;
}) {
    const { now } = desk;
    const name = partner.creator_name;
    const { details } = setup;
    return (
        <div className="flex flex-col gap-8">
            <ContractPart {...{ name, setup, desk, level, ended }} />
            <PayoutPart {...{ name, setup, desk, level, ended }} />
            <Section title="Contact details" level={level}>
                <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
                    {details ? (
                        <>
                            <Facts
                                rows={[
                                    ['Business name', details.business_name],
                                    ['Contact', details.contact_name],
                                    ['Email', details.email],
                                    ['Phone', details.phone],
                                    ['Address', details.address],
                                ]}
                            />
                            <Quiet className="mt-4">Shared {onDay(setup.details_shared_at!, now)}.</Quiet>
                        </>
                    ) : (
                        <Quiet>
                            {name} {ended ? 'had not shared them.' : 'has not shared them yet.'}
                        </Quiet>
                    )}
                </div>
            </Section>
        </div>
    );
}

interface PartProps {
    name: string;
    setup: Setup;
    desk: Desk;
    level: 'h2' | 'h3';
    ended: boolean;
}

/** The prototype has no files, and says so. */
function OpenFile({ name, desk }: { name: string; desk: Desk }) {
    return (
        <Button
            variant="secondary"
            aria-label={`Download ${name}`}
            onClick={() => desk.say('The prototype has no files.', `In the product, this downloads ${name}.`)}
        >
            <Download aria-hidden="true" />
            Download
        </Button>
    );
}

export function FileRow({
    file,
    desk,
    children,
}: {
    file: { name: string; size: number };
    desk: Desk;
    children?: React.ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <FileText aria-hidden="true" className="size-5 shrink-0 text-foreground-muted" />
            <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold wrap-anywhere">{file.name}</p>
                <p className="text-sm text-foreground-soft">
                    {children} {fileSize(file.size)}
                </p>
            </div>
            <OpenFile name={file.name} desk={desk} />
        </div>
    );
}

function ContractPart({ name, setup, desk, level, ended }: PartProps) {
    const { act, now } = desk;
    const [asking, setAsking] = useState<'accept' | 'return' | null>(null);
    const file = currentSubmission(setup);
    const state = contractOf(setup);
    const { template } = setup;
    const title = 'setup-contract';
    const decide = async (file: Submission, decision: { accept: true } | { accept: false; reason: string }) => {
        const outcome = await act!.decideContract(setup.partnership_id, file.id, file.version, decision);
        if (outcome.ok)
            desk.say(
                decision.accept ? `The contract of ${name} is accepted.` : `${name} sees that you need a new copy.`,
            );
        return notDone(outcome, decision.accept ? 'Not accepted' : 'Not sent');
    };
    const refocus = (event: Event) => {
        event.preventDefault();
        (document.querySelector<HTMLElement>('[data-contract]') ?? document.getElementById(title))?.focus();
    };
    return (
        <Section
            title="Contract"
            id={title}
            level={level}
            action={<Badge variant={CONTRACT_STATES[state].variant}>{CONTRACT_STATES[state].label}</Badge>}
        >
            <div className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6">
                {file && (
                    <FileRow file={file} desk={desk}>
                        Signed copy, sent {onDay(file.created_at, now)}.
                    </FileRow>
                )}
                {template ? (
                    <FileRow file={template} desk={desk}>
                        {template.partnership_id ? `Your template for ${name}` : 'Your template'}, version{' '}
                        {template.version}.
                    </FileRow>
                ) : (
                    <div>
                        <Quiet>You have no contract template, so there is nothing to sign.</Quiet>
                        <TextLink href={desk.href('setup-reviews/templates')}>
                            {act ? 'Add a template' : 'Contract templates'}
                        </TextLink>
                    </div>
                )}
                {!file && template && (
                    <Quiet>
                        {name} {ended ? 'had not sent a signed copy.' : 'has not sent a signed copy yet.'}
                    </Quiet>
                )}
                {state === 'changes_requested' && file?.reason && (
                    <div className="text-sm">
                        <p className="text-foreground-muted">You asked for a new copy, with this reason</p>
                        <p className="wrap-anywhere">{file.reason}</p>
                    </div>
                )}
                {state === 'accepted' && file?.decided_at && (
                    <Quiet>You accepted it on {fullDate(new Date(file.decided_at))}.</Quiet>
                )}
                {state === 'submitted' && file && !ended && (
                    <div className="border-t border-border pt-5">
                        {act ? (
                            <>
                                <p className="mb-3 text-sm text-foreground-soft">
                                    Read the signed copy beside your template. {name} sees your decision.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <Button data-contract="" onClick={() => setAsking('accept')}>
                                        Accept contract
                                    </Button>
                                    <Button variant="secondary" onClick={() => setAsking('return')}>
                                        Ask for a new copy
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <Quiet>An owner or admin decides on it.</Quiet>
                        )}
                    </div>
                )}
            </div>
            {file && (
                <>
                    <AskDialog
                        open={asking === 'accept'}
                        onOpenChange={(open) => !open && setAsking(null)}
                        title={`Accept the contract of ${name}?`}
                        description={`“${file.name}” counts as the signed agreement from now on. This cannot be taken back here.`}
                        action="Accept contract"
                        onConfirm={() => decide(file, { accept: true })}
                        onCloseAutoFocus={refocus}
                    />
                    <ConfirmDialog
                        open={asking === 'return'}
                        onOpenChange={(open) => !open && setAsking(null)}
                        title={`Ask ${name} for a new copy?`}
                        description={`The copy you have now no longer counts. It stays in the history, and ${name} uploads a new one.`}
                        action="Ask for a new copy"
                        reason={{
                            label: 'What is wrong with it',
                            hint: `${name} reads exactly this text. ${REASON_HINT}`,
                            required: true,
                        }}
                        onConfirm={async ({ reason }) =>
                            tooLong(reason) ?? (await decide(file, { accept: false, reason }))
                        }
                        onCloseAutoFocus={refocus}
                    />
                </>
            )}
        </Section>
    );
}

function PayoutPart({ name, setup, desk, level, ended }: PartProps) {
    const { act, now } = desk;
    const [asking, setAsking] = useState(false);
    const { payout, payout_change: change } = setup;
    const title = 'setup-payout';
    return (
        <Section
            title="Payout method"
            id={title}
            level={level}
            action={change && <Badge variant="warning">Changed, to confirm</Badge>}
        >
            <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
                {payout ? (
                    <>
                        <Facts
                            rows={[
                                ['Method', PAYOUT_KINDS[payout.kind]],
                                ['Bank', payout.bank_name],
                                ['Name on the account', payout.holder_name],
                                [payout.kind === 'bank' ? 'Account number' : 'Account', payout.masked],
                            ]}
                        />
                        <Quiet className="mt-4">
                            The number stays covered. An owner or admin can uncover it in the product with a password,
                            and every look is logged.
                        </Quiet>
                        {change && (
                            <div className="mt-5 border-t border-border pt-5 text-sm">
                                <p className="font-semibold">Changed {onDay(change.changed_at, now)}.</p>
                                <p className="max-w-prose">
                                    {change.previous_masked && `Before, the number was ${change.previous_masked}. `}
                                    Call {name} on a number that you already know, or ask in person, before you pay to
                                    the new one.
                                </p>
                                {act ? (
                                    <Button className="mt-4" data-payout="" onClick={() => setAsking(true)}>
                                        I confirmed it with them
                                    </Button>
                                ) : (
                                    <Quiet className="mt-3">An owner or admin confirms it.</Quiet>
                                )}
                            </div>
                        )}
                    </>
                ) : (
                    <Quiet>
                        {ended
                            ? 'No longer available, because the partnership has ended.'
                            : `${name} has not chosen one for you yet.`}
                    </Quiet>
                )}
            </div>
            {payout && (
                <AskDialog
                    open={asking}
                    onOpenChange={setAsking}
                    title={`Is ${payoutText(payout)} right?`}
                    description={`Only confirm it if ${name} told you so, not because a message asked you to. The warning goes away for everyone in your workspace.`}
                    action="Confirm the change"
                    onConfirm={async () => {
                        const outcome = await act!.confirmPayout(setup.partnership_id);
                        if (outcome.ok) desk.say(`The payout method of ${name} is confirmed.`);
                        return notDone(outcome, 'Not confirmed');
                    }}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        (
                            document.querySelector<HTMLElement>('[data-payout]') ?? document.getElementById(title)
                        )?.focus();
                    }}
                />
            )}
        </Section>
    );
}
