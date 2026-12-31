import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** The value once it has stayed the same for a short time, such as the pause after typing. The first one counts at once. */
export function useAfterPause<T>(value: T, pause = 250): T {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), pause);
        return () => clearTimeout(timer);
    }, [value, pause]);
    return settled;
}

/**
 * The value, except that it stays as it is while the mouse or a finger is down. What comes in then would move the
 * controls below it, and the press would be lost. The press itself draws nothing anew.
 */
export function useSteady<T>(value: T): T {
    const [shown, setShown] = useState(value);
    const latest = useRef(value);
    const isPressed = useRef(false);
    useLayoutEffect(() => {
        latest.current = value;
        if (!isPressed.current) setShown(value);
    }, [value]);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const press = () => {
            clearTimeout(timer);
            isPressed.current = true;
        };
        // The click comes after the finger has gone up.
        const release = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                isPressed.current = false;
                setShown(latest.current);
            }, 100);
        };
        document.addEventListener('pointerdown', press, true);
        document.addEventListener('pointerup', release, true);
        document.addEventListener('pointercancel', release, true);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('pointerdown', press, true);
            document.removeEventListener('pointerup', release, true);
            document.removeEventListener('pointercancel', release, true);
        };
    }, []);
    return shown;
}
