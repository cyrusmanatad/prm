import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { clearMessage, useMessage } from './messages';

/**
 * Shows the message of the last action. It stands before the page, so that Undo is near for the keyboard, and floats,
 * because the row it speaks of can be far down.
 */
export function MessageHost() {
    const message = useMessage();
    /** What had the focus before the message took it. */
    const before = useRef<HTMLElement>(null);

    const host = useRef<HTMLDivElement>(null);
    const hasFocus = useRef(false);
    const id = message?.id ?? 0;
    /** It has just taken the place of another message. A press can still be meant for the old one. */
    const [{ shown, isEarly }, setShown] = useState({ shown: id, isEarly: false });
    if (shown !== id) setShown({ shown: id, isEarly: shown !== 0 && id !== 0 });

    useEffect(() => {
        if (!isEarly) return;
        const timer = setTimeout(() => setShown({ shown: id, isEarly: false }), 500);
        return () => clearTimeout(timer);
    }, [id, isEarly]);

    useLayoutEffect(() => {
        // The button with the focus went with the old message.
        if (!id) hasFocus.current = false;
        else if (hasFocus.current && document.activeElement === document.body) {
            host.current?.focus({ preventScroll: true });
        }
    }, [id]);

    /** The page stays where it is, and the focus returns to it. */
    function dismiss(then?: () => void) {
        if (isEarly) return;
        flushSync(clearMessage);
        const target = before.current?.isConnected
            ? before.current
            : document.querySelector<HTMLElement>('#main h1[tabindex]');
        target?.focus({ preventScroll: true });
        then?.();
    }

    const early = isEarly && { 'aria-disabled': true };
    return (
        <div
            ref={host}
            tabIndex={-1}
            data-message={message ? '' : undefined}
            onFocus={({ target, currentTarget, relatedTarget }) => {
                hasFocus.current = true;
                // The effect above comes from nowhere.
                if (target === currentTarget && !relatedTarget) return;
                if (!currentTarget.contains(relatedTarget)) before.current = relatedTarget as HTMLElement | null;
            }}
            // React does not call it for a button that is taken away.
            onBlur={() => (hasFocus.current = false)}
            className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto w-fit max-w-xl md:bottom-6 [body:has([data-save-bar])_&]:bottom-[calc(8.25rem+env(safe-area-inset-bottom))] md:[body:has([data-save-bar])_&]:bottom-22 [body:has([data-dock])_&]:bottom-[calc(10.75rem+env(safe-area-inset-bottom))] md:[body:has([data-dock])_&]:bottom-31"
        >
            <Status key={`said-${message?.id ?? 0}`}>
                {message?.kind === 'done' ? [message.title, message.text].filter(Boolean).join(' ') : ''}
            </Status>
            {message && (
                <Notice
                    // A new message is announced as a new one.
                    key={`shown-${message.id}`}
                    kind={message.kind}
                    title={message.title}
                    className={`pointer-events-auto animate-rise-in py-2 pr-2 shadow-float ${message.kind === 'done' ? 'bg-surface' : ''}`}
                    actions={
                        <>
                            {message.action && (
                                <Button
                                    variant="ghost"
                                    aria-label={[message.action.label, message.action.about].filter(Boolean).join(': ')}
                                    {...early}
                                    onClick={() => dismiss(message.action?.run)}
                                >
                                    {message.action.label}
                                </Button>
                            )}
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Dismiss"
                                {...early}
                                onClick={() => dismiss()}
                            >
                                <X aria-hidden="true" />
                            </Button>
                        </>
                    }
                >
                    {message.text && <p>{message.text}</p>}
                </Notice>
            )}
        </div>
    );
}
