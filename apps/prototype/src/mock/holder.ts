/** The records of one area, in memory until the page is loaded again. */
export function holder<State extends object>(start: State) {
    let state = start;
    const listeners = new Set<() => void>();
    return {
        get: () => state,
        set: (next: Partial<State>) => {
            state = { ...state, ...next };
            listeners.forEach((listener) => listener());
        },
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}

/** One value for each key, made when it is first asked for. */
export function once<Key extends object, Value>(make: (key: Key) => Value) {
    const made = new WeakMap<Key, Value>();
    return (key: Key) => {
        const value = made.get(key) ?? make(key);
        made.set(key, value);
        return value;
    };
}
