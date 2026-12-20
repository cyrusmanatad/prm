import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { X } from 'lucide-react';
import { useRef } from 'react';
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

    /** The page stays where it is, and the focus returns to it. */
    function dismiss(then?: () => void) {
        flushSync(clearMessage);
        const target = before.current?.isConnected
            ? before.current
            : document.querySelector<HTMLElement>('#main h1[tabindex]');
        target?.focus({ preventScroll: true });
        then?.();
    }

    return (
        <div
            data-message={message ? '' : undefined}
            onFocus={({ currentTarget, relatedTarget }) => {
                if (!currentTarget.contains(relatedTarget)) before.current = relatedTarget as HTMLElement | null;
            }}
            className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto w-fit max-w-xl md:bottom-6 [body:has([data-save-bar])_&]:bottom-[calc(8.25rem+env(safe-area-inset-bottom))] md:[body:has([data-save-bar])_&]:bottom-22"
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
                                <Button variant="ghost" onClick={() => dismiss(message.action?.run)}>
                                    {message.action.label}
                                </Button>
                            )}
                            <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => dismiss()}>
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
