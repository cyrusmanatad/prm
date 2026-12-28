import { useState } from 'react';

/** The value, or while something holds it, the one from just before. */
export function useKept<Value>(value: Value, isHeld: boolean): Value {
    const [kept, setKept] = useState(value);
    if (isHeld) return kept;
    if (!Object.is(kept, value)) setKept(value);
    return value;
}
