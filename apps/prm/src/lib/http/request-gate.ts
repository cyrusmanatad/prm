import { REQUEST_TIMEOUT } from './transport';

/** The part of `navigator.locks` that is used. */
export interface Locks {
    request<T>(
        name: string,
        options: { mode: 'shared' | 'exclusive'; signal: AbortSignal },
        run: () => Promise<T>,
    ): Promise<T>;
}

const LOCK = 'weavdash-requests';

/**
 * Lets a session-changing step run alone (C7). Requests that have started finish first, new ones wait, and steps
 * follow one another. Every request also holds a shared browser lock and a step an exclusive one, so the other tabs
 * of this browser take part. A tab that closes gives its lock back.
 */
export class RequestGate {
    readonly #locks: Locks;
    readonly #patience: number;
    readonly #running = new Set<Promise<unknown>>();
    #steps: Promise<unknown> = Promise.resolve();
    #closed: Promise<unknown> | null = null;

    /** `patience`: how long to wait for other tabs, in milliseconds. A tab that the system suspended may never answer. */
    constructor(locks: Locks, patience = REQUEST_TIMEOUT) {
        this.#locks = locks;
        this.#patience = patience;
    }

    /** An ordinary request. */
    async pass<T>(run: () => Promise<T>): Promise<T> {
        while (this.#closed) await this.#closed;
        const running = this.#withLock('shared', run);
        const settled: Promise<unknown> = running.catch(() => {}).then(() => this.#running.delete(settled));
        this.#running.add(settled);
        return running;
    }

    /** A step that runs alone. `cancelReads` is called when new requests are held back, before the running ones are awaited. */
    alone<T>(run: () => Promise<T>, cancelReads: () => void): Promise<T> {
        return this.inTurn(async () => {
            let open = () => {};
            this.#closed = new Promise<void>((resolve) => (open = resolve));
            try {
                cancelReads();
                await Promise.all(this.#running);
                return await this.#withLock('exclusive', run);
            } finally {
                this.#closed = null;
                open();
            }
        });
    }

    /** Waits for the steps before it, but not for requests. For signing out, which nothing may hold up for long. */
    inTurn<T>(run: () => Promise<T>): Promise<T> {
        const step = this.#steps.then(run);
        this.#steps = step.catch(() => {});
        return step;
    }

    async #withLock<T>(mode: 'shared' | 'exclusive', run: () => Promise<T>): Promise<T> {
        const waiting = new AbortController();
        const timer = setTimeout(() => waiting.abort(), this.#patience);
        let started = false;
        const start = () => {
            started = true;
            clearTimeout(timer);
            return run();
        };
        try {
            return await this.#locks.request(LOCK, { mode, signal: waiting.signal }, start);
        } catch (error) {
            if (started || !waiting.signal.aborted) throw error;
            return run();
        } finally {
            clearTimeout(timer);
        }
    }
}
