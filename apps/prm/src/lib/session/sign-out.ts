import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from './context';

declare module '@tanstack/react-router' {
    interface HistoryState {
        signOut?: string;
    }
}

/** Marks the one visit of the start page that signs out. In memory, so that Back or a reload never signs out again. */
let asked: string | null = null;

/**
 * The way to sign out from a page. It goes to the start page first, so that a page with unsaved changes can ask and the
 * person can stay. Only then does the start page end the session.
 */
export function useLeaveToSignOut(): () => void {
    const navigate = useNavigate();
    return () => {
        asked = crypto.randomUUID();
        void navigate({ to: '/', state: { signOut: asked } });
    };
}

/** Ends the session. Success ends in a full page load, so only a failure is seen here. */
export function useSignOut(visit?: string) {
    const { session } = useServices();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const signOut = useCallback(async () => {
        setPending(true);
        setError(null);
        try {
            await session.signOut();
        } catch (failure) {
            setError(failure);
            setPending(false);
        }
    }, [session]);

    const wanted = visit !== undefined && visit === asked;
    const started = useRef(false);
    useEffect(() => {
        if (!wanted || started.current) return;
        started.current = true;
        asked = null;
        void signOut();
    }, [wanted, signOut]);

    const clear = useCallback(() => setError(null), []);
    return { pending: pending || wanted, error, signOut, clear };
}
