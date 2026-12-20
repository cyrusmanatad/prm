import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Status } from '@weavdash/ui/status';
import { Field } from '@weavdash/ui/field';
import { useId, useRef, useState, type ReactNode } from 'react';
import { afterDraw } from '../../app/save';
import type { Desk } from '../programme/desk';
import { contractOf, currentSubmission, onDay, payoutText, stepsOf } from '../programme/model';
import { AskDialog, Facts, focusOn, notDone, Quiet, Section, useSave } from '../programme/parts';
import type { CreatorSetup as Own, Partnership, Setup } from '../programme/types';
import { FileRow } from '../setup/brand-setup';

const MOST = 10 * 1024 * 1024;

/** The three things a Brand needs before it can work with a creator. Each one says what the Brand gets to see. */
export function CreatorSetup({
    partnership,
    setup,
    own,
    brand,
    desk,
}: {
    partnership: Partnership;
    setup: Setup;
    /** The details and payout methods of the workspace. */
    own: Own;
    brand: string;
    desk: Desk;
}) {
    const steps = stepsOf(setup);
    const missing = Object.values(steps).filter((done) => !done).length;
    return (
        <div className="flex flex-col gap-8">
            <p className="text-foreground-soft">
                {missing
                    ? `${missing} of 3 steps ${missing === 1 ? 'is' : 'are'} missing.`
                    : `${brand} has everything it needs from you.`}
            </p>
            <Details {...{ partnership, setup, own, brand, desk }} />
            <Payout {...{ partnership, setup, own, brand, desk }} />
            <Contract {...{ partnership, setup, brand, desk }} />
        </div>
    );
}

interface PartProps {
    partnership: Partnership;
    setup: Setup;
    own: Own;
    brand: string;
    desk: Desk;
}

const StepState = ({ done, children }: { done: boolean; children: string }) => (
    <Badge variant={done ? 'success' : 'neutral'}>{children}</Badge>
);
const Box = ({ children }: { children: ReactNode }) => (
    <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">{children}</div>
);

function Details({ partnership, setup, own, brand, desk }: PartProps) {
    const [asking, setAsking] = useState(false);
    const save = useSave();
    const shared = Boolean(setup.details_shared_at);
    const { details } = own;
    const share = async () => {
        const outcome = await desk.act!.shareDetails(partnership.id);
        if (outcome.ok) desk.say(shared ? `${brand} no longer sees your details.` : `${brand} sees your details now.`);
        return outcome;
    };
    return (
        <Section
            title="Your details"
            id="own-details"
            level="h3"
            action={<StepState done={shared}>{shared ? 'Shared' : 'Not shared'}</StepState>}
        >
            <Box>
                <SaveProblem save={save} />
                <Facts
                    rows={[
                        ['Business name', details.business_name],
                        ['Contact', details.contact_name],
                        ['Email', details.email],
                        ['Phone', details.phone],
                        ['Address', details.address],
                    ]}
                />
                <Quiet className="mt-4">
                    {shared
                        ? `${brand} sees this since ${onDay(setup.details_shared_at!, desk.now).replace(/^on /, '')}, with every later change.`
                        : `${brand} sees none of this yet.`}
                </Quiet>
                {desk.act && (
                    <Button
                        variant={shared ? 'ghost' : 'primary'}
                        className={shared ? 'mt-2 -ml-4' : 'mt-4'}
                        data-details=""
                        pending={save.pending}
                        onClick={() =>
                            shared
                                ? setAsking(true)
                                : void save.run(share, () => afterDraw(() => focusOn('own-details')))
                        }
                    >
                        {shared ? 'Stop sharing' : `Share with ${brand}`}
                    </Button>
                )}
            </Box>
            <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={`Stop sharing your details with ${brand}?`}
                description={`${brand} no longer sees your address and contact, so it may not know where to send a reward. You can share them again.`}
                action="Stop sharing"
                onConfirm={async () => notDone(await share(), 'Still shared')}
            />
        </Section>
    );
}

const NO_METHOD = 'none';

function Payout({ partnership, setup, own, brand, desk }: PartProps) {
    const current = setup.payout?.id ?? NO_METHOD;
    const [chosen, setChosen] = useState(current);
    const [asking, setAsking] = useState(false);
    const method = own.methods.find(({ id }) => id === chosen);
    const changed = chosen !== current;
    return (
        <Section
            title="Payout method"
            id="own-payout"
            level="h3"
            action={<StepState done={Boolean(setup.payout)}>{setup.payout ? 'Chosen' : 'Not chosen'}</StepState>}
        >
            <Box>
                {setup.payout ? (
                    <p className="text-sm">
                        {brand} sees <strong>{payoutText(setup.payout)}</strong>, {setup.payout.holder_name}.
                    </p>
                ) : (
                    <p className="text-sm">{brand} does not know yet where to pay you.</p>
                )}
                {setup.payout_change && (
                    <Quiet className="mt-1">You changed it. {brand} confirms it with you before it pays.</Quiet>
                )}
                {desk.act && (
                    <div className="mt-4 flex flex-wrap items-end gap-3">
                        <Field label={`Pay me at`} className="w-full sm:w-80">
                            <Select value={chosen} onValueChange={setChosen}>
                                {own.methods.map((row) => (
                                    <SelectItem key={row.id} value={row.id}>
                                        {payoutText(row)}
                                    </SelectItem>
                                ))}
                                <SelectItem value={NO_METHOD}>Do not share a method</SelectItem>
                            </Select>
                        </Field>
                        <Button variant="secondary" data-payout="" disabled={!changed} onClick={() => setAsking(true)}>
                            Save method
                        </Button>
                    </div>
                )}
                <Quiet className="mt-4">
                    The number is covered for {brand}. Its owners and admins can uncover it with their password, and
                    every look is logged. WeavDash never moves money.
                </Quiet>
            </Box>
            <AskDialog
                open={asking}
                onOpenChange={setAsking}
                title={method ? `Use ${payoutText(method)} for ${brand}?` : `Share no payout method with ${brand}?`}
                description={
                    method
                        ? setup.payout
                            ? `${brand} no longer sees ${payoutText(setup.payout)}. It is asked to confirm the change with you before it pays.`
                            : `${brand} sees the covered number and your name, and can pay you there.`
                        : `${brand} no longer sees ${setup.payout ? payoutText(setup.payout) : 'a method'}, and cannot pay you until you choose one.`
                }
                action={method ? 'Use this method' : 'Share no method'}
                onConfirm={async () => {
                    const outcome = await desk.act!.choosePayout(partnership.id, method?.id ?? null);
                    if (outcome.ok)
                        desk.say(
                            method ? `${brand} sees ${payoutText(method)} now.` : `${brand} sees no payout method now.`,
                        );
                    return notDone(outcome, 'Not changed');
                }}
                onCloseAutoFocus={(event) => {
                    const button = document.querySelector<HTMLButtonElement>('[data-payout]');
                    if (button && !button.disabled) return;
                    event.preventDefault();
                    focusOn('own-payout');
                }}
            />
        </Section>
    );
}

function Contract({ partnership, setup, brand, desk }: Omit<PartProps, 'own'>) {
    const state = contractOf(setup);
    const file = currentSubmission(setup);
    const input = useRef<HTMLInputElement>(null);
    const hint = useId();
    const [error, setError] = useState('');
    const save = useSave();
    const { act, now } = desk;
    const open = state === 'awaiting' || state === 'changes_requested';
    const labels = {
        awaiting: 'Not signed yet',
        submitted: `${brand} checks it`,
        changes_requested: 'A new copy is needed',
        accepted: 'Accepted',
    };
    function upload(picked: File | undefined) {
        if (!picked) return;
        if (!/\.pdf$/i.test(picked.name) || picked.size > MOST) {
            setError('Choose a PDF of at most 10 MB.');
            return;
        }
        setError('');
        void save.run(
            () => act!.uploadContract(partnership.id, { name: picked.name, size: picked.size }),
            () => {
                desk.say(`${brand} has your signed copy.`, 'You see here when it is accepted.');
                afterDraw(() => focusOn('own-contract'));
            },
        );
    }
    return (
        <Section
            title="Contract"
            id="own-contract"
            level="h3"
            action={
                setup.template && (
                    <Badge
                        variant={
                            state === 'accepted' ? 'success' : state === 'changes_requested' ? 'warning' : 'neutral'
                        }
                    >
                        {labels[state]}
                    </Badge>
                )
            }
        >
            <Box>
                {setup.template ? (
                    <div className="flex flex-col gap-5">
                        <FileRow file={setup.template} desk={desk}>
                            The agreement of {brand}, version {setup.template.version}.
                        </FileRow>
                        {file && (
                            <FileRow file={file} desk={desk}>
                                Your signed copy, sent {onDay(file.created_at, now)}.
                            </FileRow>
                        )}
                        {state === 'changes_requested' && file?.reason && (
                            <div className="rounded-md bg-warning-soft px-4 py-3 text-sm">
                                <p className="font-semibold">{brand} needs a new copy</p>
                                <p className="wrap-anywhere">{file.reason}</p>
                            </div>
                        )}
                        {open && act && (
                            <div>
                                <SaveProblem save={save} />
                                {/* The button opens the file field, which browsers draw in their own way. */}
                                <input
                                    ref={input}
                                    type="file"
                                    accept="application/pdf,.pdf"
                                    aria-label="Signed contract as a PDF"
                                    tabIndex={-1}
                                    className="sr-only"
                                    onChange={(event) => {
                                        upload(event.target.files?.[0]);
                                        event.target.value = '';
                                    }}
                                />
                                <Button
                                    pending={save.pending}
                                    aria-describedby={hint}
                                    onClick={() => input.current?.click()}
                                >
                                    Upload a signed copy
                                </Button>
                                <p id={hint} className="mt-2 text-sm text-foreground-muted">
                                    A PDF of at most 10 MB. It goes to {brand} at once, and you cannot replace it while
                                    it is checked.
                                </p>
                                {error && (
                                    <p role="alert" className="mt-1 text-sm text-danger">
                                        {error}
                                    </p>
                                )}
                            </div>
                        )}
                        {state === 'accepted' && file?.decided_at && (
                            <Quiet>Accepted {onDay(file.decided_at, now)}.</Quiet>
                        )}
                    </div>
                ) : (
                    <Quiet>{brand} has no agreement for you to sign yet.</Quiet>
                )}
            </Box>
        </Section>
    );
}

function SaveProblem({ save }: { save: ReturnType<typeof useSave> }) {
    return (
        <>
            <Status>{save.pending ? 'Saving…' : ''}</Status>
            {save.problem && (
                <Notice kind={save.problem.kind} title={save.problem.title} className="mb-4">
                    <p>{save.problem.text}</p>
                </Notice>
            )}
        </>
    );
}
