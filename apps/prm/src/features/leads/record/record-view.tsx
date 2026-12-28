import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { TextLink } from '@weavdash/ui/link';
import { Stage } from '@weavdash/ui/stage';
import { Status } from '@weavdash/ui/status';
import { ChevronDown, Pencil } from 'lucide-react';
import { useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { money } from '../../../lib/format';
import { useWorkspace } from '../../../lib/session/context';
import { useKeepForm } from '../../../lib/session/open-forms';
import type { LeadDetail } from '../api/schemas.ts';
import { stageName } from '../lib/stage-name';
import { wordsFor, type Words } from '../lib/words';
import { StageMenu } from '../move/stage-menu';
import type { Access } from './access';
import { EditLead } from './edit-lead';
import { historyOf } from './history';
import { HistoryView } from './history-view';
import { NextAction } from './next-action';
import { NextActionDialog } from './next-action-dialog';
import { RecordSide } from './record-side';
import { BackToList, NotFound, ReadOnlyNote } from './states';
import { THREAD } from './thread';
import { useLeadActions } from './use-lead-actions';

/** A lead with its forms. They stay open while the page behind them reads the lead again for another role. */
export function RecordView({
    lead,
    instead,
    access,
    isGone,
    now,
}: {
    lead: LeadDetail | null;
    /** Stands in place of a lead that is not there. */
    instead: ReactNode;
    access: Access;
    /** It was deleted while it was open. A form that is open stays, so that what was typed can be copied. */
    isGone: boolean;
    now: Date;
}) {
    const words = wordsFor(useWorkspace());
    /** The forms hold on to the lead that they were opened with. */
    const [edit, setEdit] = useState<{ open: boolean; count: number; lead: LeadDetail | null }>({
        open: false,
        count: 0,
        lead: null,
    });
    const [next, setNext] = useState<{ open: boolean; lead: LeadDetail; now: Date } | null>(null);
    const title = useRef<HTMLHeadingElement>(null);
    const nextTitle = useRef<HTMLHeadingElement>(null);
    useKeepForm(edit.open || Boolean(next?.open));

    if (isGone && !edit.open) {
        // The dialog goes with the lead. Left open here, it would come back with the lead or with another role.
        if (next) setNext(null);
        return <NotFound />;
    }
    return (
        <>
            {lead ? (
                <Page
                    lead={lead}
                    words={words}
                    canWrite={access.canWrite === true}
                    now={now}
                    onEdit={() => setEdit(({ count }) => ({ open: true, count: count + 1, lead }))}
                    onChoose={() => setNext({ open: true, lead, now })}
                    title={title}
                    next={nextTitle}
                />
            ) : (
                instead
            )}
            {/* An open form stays when the role changes, so that what was typed can be copied. */}
            {edit.lead && (
                <EditLead
                    key={edit.count}
                    lead={edit.lead}
                    words={words}
                    access={access}
                    open={edit.open}
                    onClose={() => setEdit((last) => ({ ...last, open: false }))}
                    // If the button is still there, the sheet then gives it the focus.
                    onCloseAutoFocus={() => (title.current ?? document.getElementById('main'))?.focus()}
                />
            )}
            {next && (
                <NextActionDialog
                    open={next.open}
                    lead={next.lead}
                    now={next.now}
                    words={words}
                    access={access}
                    onClose={() => setNext({ ...next, open: false })}
                    headingRef={nextTitle}
                />
            )}
        </>
    );
}

/** One relationship: who it is and where it stands, what comes next, and everything that happened. */
function Page({
    lead,
    words,
    canWrite,
    now,
    onEdit,
    onChoose,
    title,
    next,
}: {
    lead: LeadDetail;
    words: Words;
    canWrite: boolean;
    now: Date;
    onEdit: () => void;
    onChoose: () => void;
    title: Ref<HTMLHeadingElement>;
    next: RefObject<HTMLHeadingElement | null>;
}) {
    const details = useRef<HTMLHeadingElement>(null);
    const { move, setNext, isPending } = useLeadActions(lead.id);
    return (
        <>
            {!canWrite && (
                <div className="mb-6">
                    <ReadOnlyNote words={words} />
                </div>
            )}
            <header className="mb-6 md:mb-8">
                <BackToList />
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0 flex-1 basis-full sm:basis-72">
                        <h1 ref={title} tabIndex={-1} className="wrap-anywhere outline-none md:text-2xl">
                            {lead.brand_name}
                        </h1>
                        <Contact name={lead.contact_name} email={lead.contact_email} />
                    </div>
                    <div className="-ml-4 flex flex-wrap items-center gap-1 max-sm:order-1 sm:ml-0">
                        {/* The details stand below the history there, which can be long. */}
                        <Button variant="ghost" onClick={() => details.current?.focus()} className="xl:hidden">
                            Notes and onboarding
                        </Button>
                        {canWrite && (
                            <Button variant="secondary" disabled={isPending} onClick={onEdit}>
                                <Pencil aria-hidden="true" />
                                Edit
                            </Button>
                        )}
                    </div>
                    <div className="flex basis-full flex-wrap items-center gap-x-4 gap-y-2">
                        {canWrite ? (
                            <StageMenu lead={lead} pending={isPending} onMove={(stage) => void move(lead, stage)}>
                                <Button
                                    variant="secondary"
                                    pending={isPending}
                                    aria-label={`Stage: ${stageName(lead.stage)}. Change it`}
                                    // The button would make its mark as small as an icon.
                                    className="pr-3 [&_span_svg]:h-3 [&_span_svg]:w-7"
                                >
                                    <Stage stage={lead.stage} className="font-semibold" />
                                    <ChevronDown aria-hidden="true" />
                                </Button>
                            </StageMenu>
                        ) : (
                            <Stage stage={lead.stage} className="min-h-control font-semibold" />
                        )}
                        <p className="min-w-0 text-lg font-semibold wrap-anywhere tabular-nums">
                            {lead.value_minor === '0' ? (
                                <span className="text-sm font-normal text-foreground-muted">No value yet</span>
                            ) : (
                                money({ currency: lead.currency, amount_minor: lead.value_minor })
                            )}
                        </p>
                    </div>
                </div>
                <Status>{isPending ? 'Saving…' : ''}</Status>
            </header>

            <div className="grid items-start gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="min-w-0 rounded-lg border border-border bg-surface">
                    <NextAction
                        lead={lead}
                        now={now}
                        canWrite={canWrite}
                        pending={isPending}
                        onSet={(due) => void setNext(lead, due, now)}
                        onChoose={onChoose}
                        headingRef={next}
                    />
                    <div className="relative border-t border-border">
                        <span
                            aria-hidden="true"
                            className={cn('absolute top-0 bottom-9 ml-px w-0.5 rounded-full bg-progress', THREAD)}
                        />
                        <HistoryView {...historyOf(lead, now)} now={now} />
                    </div>
                </div>
                <RecordSide lead={lead} words={words} now={now} headingRef={details} />
            </div>
        </>
    );
}

function Contact({ name, email }: { name: string | null; email: string | null }) {
    if (!name && !email) return null;
    return (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 wrap-anywhere text-foreground-soft">
            {name && <span className="min-w-0">{name}</span>}
            {email && (
                <TextLink
                    // An address may hold characters that would add a subject or another recipient.
                    href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`}
                    className="inline-flex min-h-control min-w-0 items-center text-sm"
                >
                    {email}
                </TextLink>
            )}
        </p>
    );
}
