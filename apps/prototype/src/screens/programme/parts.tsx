import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import type { ConfirmResult } from '@weavdash/ui/confirm-dialog';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { Notice } from '@weavdash/ui/notice';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@weavdash/ui/sheet';
import { Status } from '@weavdash/ui/status';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { afterDraw } from '../../app/save';
import { PRESSED, ROW_LINK } from '../leads/parts';
import type { Outcome } from '../leads/types';

/** The title of a page, what it says in one sentence, and its main action. */
export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
    return (
        <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 md:mb-8">
            <div className="min-w-0 flex-1 basis-72">
                <h1 tabIndex={-1} className="wrap-anywhere outline-none">
                    {title}
                </h1>
                {children && <div className="mt-1 max-w-2xl text-foreground-soft">{children}</div>}
            </div>
            {action}
        </header>
    );
}

/** A titled part of a page. The title can take the focus when a control in the part goes away. */
export function Section({
    title,
    id,
    action,
    level: Heading = 'h2',
    className,
    children,
}: {
    title: string;
    /** To move the focus to the title. */
    id?: string;
    action?: ReactNode;
    level?: 'h2' | 'h3';
    className?: string;
    children: ReactNode;
}) {
    const own = useId();
    return (
        <section aria-labelledby={id ?? own} className={cn('min-w-0', className)}>
            <div className="mb-2 flex min-h-control flex-wrap items-center justify-between gap-x-6 gap-y-1">
                <Heading
                    id={id ?? own}
                    tabIndex={-1}
                    className={cn('rounded-sm', Heading === 'h3' && 'font-sans text-base')}
                >
                    {title}
                </Heading>
                {action}
            </div>
            {children}
        </section>
    );
}

export const focusOn = (id: string) => document.getElementById(id)?.focus();

export const Quiet = ({ className, children }: { className?: string; children: ReactNode }) => (
    <p className={cn('text-sm text-foreground-muted', className)}>{children}</p>
);

/** The consequences in a question, one below the other. What does not apply is left out. */
export const Consequences = ({ of }: { of: (string | false | null | undefined)[] }) =>
    of
        .filter((text) => Boolean(text))
        .map((text, index) => (
            <span key={index} className="mt-2 block first:mt-0">
                {text}
            </span>
        ));

/** A calm surface that holds rows. */
export function Rows({ label, children }: { label?: string; children: ReactNode }) {
    return (
        <ul aria-label={label} className="divide-y divide-border rounded-lg border border-border bg-surface">
            {children}
        </ul>
    );
}

/** One record in a list: its name leads to it, then what it is about, its state, and what can be done. */
export function Row({
    id,
    name,
    href,
    detail,
    state,
    when,
    action,
}: {
    /** The part of the address, so that the focus finds the way back to this row. */
    id: string;
    name: ReactNode;
    href?: string;
    detail?: ReactNode;
    state?: ReactNode;
    when?: ReactNode;
    /** Lies over the link of the row. */
    action?: ReactNode;
}) {
    return (
        <li
            data-lead={id}
            className={cn(
                'relative flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 first:rounded-t-lg last:rounded-b-lg sm:px-6',
                href && 'transition-colors hover:bg-background',
            )}
        >
            <div className="min-w-0 flex-1 basis-64">
                {href ? (
                    <AppLink href={href} className={ROW_LINK}>
                        {name}
                    </AppLink>
                ) : (
                    <p className="font-semibold wrap-anywhere">{name}</p>
                )}
                {detail && <div className="text-sm wrap-anywhere text-foreground-soft">{detail}</div>}
            </div>
            {(state || when) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground-soft">
                    {state}
                    {when}
                </div>
            )}
            {action && <div className="relative flex flex-wrap items-center gap-1">{action}</div>}
        </li>
    );
}

/** What a list says when it has no rows. */
export const EmptyRow = ({ children }: { children: ReactNode }) => (
    <p className="rounded-lg border border-border bg-surface px-5 py-5 text-sm text-foreground-soft sm:px-6">
        {children}
    </p>
);

/** Short facts with their names. */
export function Facts({ rows, className }: { rows: [string, ReactNode][]; className?: string }) {
    return (
        <dl className={cn('grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2', className)}>
            {rows
                .filter(([, value]) => value !== null && value !== undefined && value !== '')
                .map(([name, value]) => (
                    <div key={name} className="min-w-0">
                        <dt className="text-foreground-muted">{name}</dt>
                        <dd className="font-medium wrap-anywhere">{value}</dd>
                    </div>
                ))}
        </dl>
    );
}

/** A few choices that filter a list. */
export function Choices<Value extends string>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: Value;
    options: { value: Value; label: string; count?: number }[];
    onChange: (value: Value) => void;
}) {
    return (
        <div role="group" aria-label={label} className="mb-4 flex flex-wrap gap-2">
            {options.map((option) => (
                <Button
                    key={option.value}
                    variant="secondary"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                    className={PRESSED}
                >
                    {option.label}
                    {option.count !== undefined && <span className="font-normal tabular-nums">{option.count}</span>}
                </Button>
            ))}
        </div>
    );
}

// ----- Saving -------------------------------------------------------------------------------

type Failed = Extract<Outcome, { ok: false }>;

/** Why a question was not carried out. After a conflict the latest state must be seen first, so there is no second try. */
export function notDone(outcome: Outcome<unknown>, what: string): ConfirmResult {
    if (outcome.ok) return undefined;
    if (outcome.problem === 'refused') return { message: `${what}. ${outcome.message}`, final: true };
    return outcome.problem === 'conflict'
        ? {
              message: `${what}. Someone else changed it first. Close this to see the latest state.`,
              final: true,
          }
        : { message: `${what}. WeavDash did not answer, so nothing has changed.` };
}

interface Problem {
    kind: 'error' | 'conflict';
    title: string;
    text: string;
}
const problemOf = (outcome: Failed): Problem =>
    outcome.problem === 'conflict'
        ? {
              kind: 'conflict',
              title: 'Someone else saved this first',
              text: 'What you entered is still here. Check it against the latest version, then save again.',
          }
        : {
              kind: 'error',
              title: 'Not saved',
              text:
                  outcome.problem === 'refused'
                      ? outcome.message
                      : 'WeavDash did not answer. What you entered is still here; try again.',
          };

/** The longest reason that the server takes. */
const REASON = 500;
export const REASON_HINT = `At most ${REASON} characters.`;
/** Stops a reason that would be cut. */
export const tooLong = (reason: string) =>
    reason.length > REASON
        ? { reasonError: `This has ${reason.length} characters. Use at most ${REASON}.` }
        : undefined;

/**
 * One save at a time. It keeps the problem until the next try. `gone` runs when the latest state took the form away, and
 * its notice with it.
 */
export function useSave(gone?: () => void) {
    const id = useId();
    const stopped = useRef(false);
    const [pending, setPending] = useState(false);
    const [problem, setProblem] = useState<Problem | null>(null);
    const busy = useRef(false);
    async function run<Value>(
        work: () => Promise<Outcome<Value>>,
        onDone: (value: Value) => void,
        /** For a form that the latest state takes away, so that its own notice would be lost. */
        onConflict?: () => void,
    ) {
        if (busy.current) return;
        busy.current = true;
        setPending(true);
        setProblem(null);
        const outcome = await work();
        busy.current = false;
        setPending(false);
        if (outcome.ok) onDone(outcome.value);
        else if (outcome.problem === 'conflict' && onConflict) onConflict();
        else {
            setProblem(problemOf(outcome));
            afterDraw(() => document.getElementById(id) ?? gone?.());
        }
    }
    /**
     * The same for a question that the form asks first. A conflict closes the question, and the form shows it like its
     * own: what was typed stays, beside the latest version. `again` is what to do then: "share again".
     */
    async function ask(work: () => Promise<Outcome<unknown>>, what: string, again: string): Promise<ConfirmResult> {
        setProblem(null);
        const outcome = await work();
        stopped.current = !outcome.ok && outcome.problem === 'conflict';
        if (!stopped.current) return notDone(outcome, what);
        setProblem({
            kind: 'conflict',
            title: `${what}. Someone else changed it first`,
            text: `What you entered is still here. Check it against the latest version, then ${again}.`,
        });
        return undefined;
    }
    /** For `onCloseAutoFocus` of that question. After a conflict the focus goes to the notice, and this says so. */
    function toNotice(event: Event) {
        if (!stopped.current) return false;
        stopped.current = false;
        event.preventDefault();
        const notice = document.getElementById(id);
        if (notice) notice.focus();
        else gone?.();
        return true;
    }
    return { id, pending, problem, run, ask, toNotice };
}
export type Save = ReturnType<typeof useSave>;

export function SaveState({ id, pending, problem }: Pick<Save, 'id' | 'pending' | 'problem'>) {
    return (
        <>
            <Status>{pending ? 'Saving…' : ''}</Status>
            {problem && (
                <div id={id} tabIndex={-1} className="rounded-md">
                    <Notice kind={problem.kind} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                </div>
            )}
        </>
    );
}

const MOST = 10 * 1024 * 1024;
/** Chooses a PDF. The button opens the file field, which browsers draw in their own way. */
export function PickFile({
    label,
    field,
    hint,
    pending,
    variant,
    onPick,
}: {
    label: string;
    /** The name of the file field: "Signed contract as a PDF". */
    field: string;
    hint: string;
    pending?: boolean;
    variant?: 'primary' | 'secondary';
    onPick: (file: { name: string; size: number }) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const id = useId();
    const [error, setError] = useState('');
    return (
        <div>
            <input
                ref={input}
                type="file"
                accept="application/pdf,.pdf"
                aria-label={field}
                tabIndex={-1}
                className="sr-only"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const fits = /\.pdf$/i.test(file.name) && file.size <= MOST;
                    setError(fits ? '' : 'Choose a PDF of at most 10 MB.');
                    if (fits) onPick({ name: file.name, size: file.size });
                }}
            />
            <Button variant={variant} pending={pending} aria-describedby={id} onClick={() => input.current?.click()}>
                {label}
            </Button>
            <p id={id} className="mt-2 text-sm text-foreground-muted">
                {hint}
            </p>
            {error && (
                <p role="alert" className="mt-1 text-sm text-danger">
                    {error}
                </p>
            )}
        </div>
    );
}

/** Counts how often something was opened. As a `key` it makes a form start anew, and still lets it close softly. */
export function useRound(open: boolean) {
    const [round, setRound] = useState({ open, number: 0 });
    if (round.open !== open) setRound({ open, number: round.number + Number(open) });
    return round.number;
}

/** A short form beside the page. A click next to it does not throw away what was typed. */
export function FormSheet({
    open,
    onOpenChange,
    title,
    description,
    submit,
    save,
    onSubmit,
    over = false,
    onCloseAutoFocus,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: ReactNode;
    /** The button: "Send claim". */
    submit: string;
    save: Save;
    onSubmit: () => void;
    /** Nothing is left to send, so it can only be closed. */
    over?: boolean;
    onCloseAutoFocus?: (event: Event) => void;
    children: ReactNode;
}) {
    const close = useRef<HTMLButtonElement>(null);
    // The button that sent it is gone.
    useEffect(() => {
        if (over) close.current?.focus();
    }, [over]);
    return (
        <Sheet open={open} onOpenChange={(next) => !save.pending && onOpenChange(next)}>
            <SheetContent onInteractOutside={(event) => event.preventDefault()} onCloseAutoFocus={onCloseAutoFocus}>
                <form
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        onSubmit();
                    }}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <SheetHeader>
                        <SheetTitle>{title}</SheetTitle>
                        <SheetDescription>{description}</SheetDescription>
                    </SheetHeader>
                    <SheetBody className="flex flex-col gap-5">
                        <SaveState {...save} />
                        {children}
                    </SheetBody>
                    <SheetFooter>
                        <Button
                            ref={close}
                            variant="secondary"
                            disabled={save.pending}
                            onClick={() => onOpenChange(false)}
                        >
                            {over ? 'Close' : 'Cancel'}
                        </Button>
                        {!over && (
                            <Button type="submit" pending={save.pending}>
                                {submit}
                            </Button>
                        )}
                    </SheetFooter>
                </form>
            </SheetContent>
        </Sheet>
    );
}

/**
 * Asks before a step that cannot be taken back but destroys nothing, such as sharing a brief. `ConfirmDialog` of the
 * design system is red, which would say the wrong thing here.
 */
export function AskDialog({
    open,
    onOpenChange,
    title,
    description,
    action,
    onConfirm,
    onCloseAutoFocus,
    children,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: ReactNode;
    action: string;
    onConfirm: () => Promise<ConfirmResult>;
    onCloseAutoFocus?: (event: Event) => void;
    children?: ReactNode;
}) {
    const busyRef = useRef(false);
    return (
        <Dialog open={open} onOpenChange={(next) => !busyRef.current && onOpenChange(next)}>
            <DialogContent
                closeButton={false}
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <Ask {...{ title, description, action, onConfirm, busyRef }} close={() => onOpenChange(false)}>
                    {children}
                </Ask>
            </DialogContent>
        </Dialog>
    );
}

function Ask({
    title,
    description,
    action,
    onConfirm,
    busyRef,
    close,
    children,
}: {
    title: string;
    description: ReactNode;
    action: string;
    onConfirm: () => Promise<ConfirmResult>;
    busyRef: React.RefObject<boolean>;
    close: () => void;
    children?: ReactNode;
}) {
    const [pending, setPending] = useState(false);
    const [failure, setFailure] = useState<{ message: string; final?: boolean } | null>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    // The button that had the focus is gone.
    useEffect(() => {
        if (failure?.final) cancel.current?.focus();
    }, [failure]);
    async function confirm() {
        if (busyRef.current) return;
        busyRef.current = true;
        setPending(true);
        setFailure(null);
        // A rejection means that the result is unknown, so there is no second try.
        const result = await onConfirm().catch((error: unknown) => {
            reportError(error);
            return {
                message: 'We do not know whether this worked. Close this and check before you try again.',
                final: true,
            };
        });
        busyRef.current = false;
        setPending(false);
        if (!result) close();
        else if ('message' in result) setFailure(result);
    }
    return (
        <>
            <DialogHeader className="pr-0">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {children && <DialogBody>{children}</DialogBody>}
            <Status>{pending ? `Working: ${action}` : ''}</Status>
            {failure && <Notice kind="error" title={failure.message} className="shrink-0" />}
            <DialogFooter>
                <Button ref={cancel} variant="secondary" disabled={pending} onClick={close}>
                    {failure?.final ? 'Close' : 'Cancel'}
                </Button>
                {!failure?.final && (
                    <Button pending={pending} onClick={() => void confirm()}>
                        {action}
                    </Button>
                )}
            </DialogFooter>
        </>
    );
}
