'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { Button } from './button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from './dialog';
import { Field } from './field';
import { Notice } from './notice';
import { Status } from './status';
import { Textarea } from './textarea';

const UNKNOWN = {
    title: 'We do not know whether this worked',
    text: 'There was no answer. Close this and check before you try again.',
    final: true,
};

type Failure = { title: string; text?: string; final?: boolean };

type ConfirmDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** A question that names the record: "Remove Fern & Field?" */
    title: string;
    /** What happens to it, and whether it can be undone. */
    description: ReactNode;
    /** The verb and its object, as on the button that led here: "Remove lead". Never "OK" or "Yes". */
    action: string;
    /** Asks why. The answer is passed to `onConfirm`. */
    reason?: { label: string; hint?: string; required?: boolean };
    /**
     * Does the work. It runs once at a time, and the dialog cannot be closed meanwhile. Resolve with nothing when it is
     * done: the dialog closes. Resolve with the message of the server when it refused: the dialog stays open and shows
     * it. A rejection means that the result is unknown, so the dialog offers no second try.
     */
    onConfirm: (reason: string) => Promise<string | void>;
    /** The focus returns to the control that opened the dialog. If the action removed that control, move it here. */
    onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
};

/**
 * Asks before something is destroyed or someone loses access. Do not use it for saving, for leaving a page or for what
 * can be undone. Keep it outside forms and menus, and open it by state.
 */
export function ConfirmDialog({ open, onOpenChange, onCloseAutoFocus, ...props }: ConfirmDialogProps) {
    const busyRef = useRef(false);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const change = (next: boolean) => {
        if (!busyRef.current) onOpenChange(next);
    };
    return (
        <Dialog open={open} onOpenChange={change}>
            <DialogContent
                role="alertdialog"
                closeButton={false}
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    cancelRef.current?.focus();
                }}
                // A click beside it would throw away the reason.
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <Question {...props} busyRef={busyRef} cancelRef={cancelRef} close={() => change(false)} />
            </DialogContent>
        </Dialog>
    );
}

/** Mounted anew each time the dialog opens, so that nothing is left from the last time. */
function Question({
    title,
    description,
    action,
    reason,
    onConfirm,
    busyRef,
    cancelRef,
    close,
}: Omit<ConfirmDialogProps, 'open' | 'onOpenChange' | 'onCloseAutoFocus'> & {
    busyRef: RefObject<boolean>;
    cancelRef: RefObject<HTMLButtonElement | null>;
    close: () => void;
}) {
    const reasonId = useId();
    const [text, setText] = useState('');
    const [missing, setMissing] = useState(false);
    const [pending, setPending] = useState(false);
    const [failure, setFailure] = useState<Failure | null>(null);

    // Its button is gone, and Cancel can have the focus again only after it has been drawn.
    useEffect(() => {
        if (failure?.final) cancelRef.current?.focus();
    }, [failure, cancelRef]);

    async function confirm() {
        // A second click can come before the button has been drawn as working.
        if (busyRef.current) return;
        if (reason?.required && !text.trim()) {
            setMissing(true);
            document.getElementById(reasonId)?.focus();
            return;
        }
        busyRef.current = true;
        setPending(true);
        setFailure(null);
        let result: Failure | null = null;
        try {
            const message = await onConfirm(text.trim());
            if (message) result = { title: message };
        } catch (error) {
            result = UNKNOWN;
            reportError(error);
        }
        busyRef.current = false;
        setPending(false);
        setFailure(result);
        if (!result) close();
    }

    return (
        <>
            <DialogHeader className="pr-0">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {reason && (
                <DialogBody>
                    <Field
                        id={reasonId}
                        label={reason.label}
                        hint={reason.hint}
                        required={reason.required}
                        error={missing && 'Enter a reason.'}
                    >
                        <Textarea
                            value={text}
                            readOnly={pending}
                            onChange={(event) => {
                                setText(event.target.value);
                                setMissing(false);
                            }}
                        />
                    </Field>
                </DialogBody>
            )}
            <Status>{pending ? `Working: ${action}` : ''}</Status>
            {failure && (
                <Notice kind="error" title={failure.title} className="shrink-0">
                    {failure.text && <p>{failure.text}</p>}
                </Notice>
            )}
            <DialogFooter>
                <Button ref={cancelRef} variant="secondary" disabled={pending} onClick={close}>
                    {failure?.final ? 'Close' : 'Cancel'}
                </Button>
                {!failure?.final && (
                    <Button variant="danger" pending={pending} onClick={() => void confirm()}>
                        {action}
                    </Button>
                )}
            </DialogFooter>
        </>
    );
}
