import { afterEach, expect, test, vi } from 'vitest';
import { RequestGate, type Locks } from '../src/lib/http/request-gate';

afterEach(() => vi.useRealTimers());

const free: Locks = { request: (_name, _options, run) => run() };

/** Locks that another tab never gives back. */
const taken: Locks = {
    request: (_name, { signal }) =>
        new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))),
        ),
};

function task(log: string[], name: string) {
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    const run = async () => {
        log.push(`${name} starts`);
        await done;
        log.push(`${name} ends`);
    };
    return { run, finish };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('a step waits for running requests, holds new ones back, and steps follow one another', async () => {
    const gate = new RequestGate(free);
    const log: string[] = [];
    const [write, first, second, late] = ['write', 'first', 'second', 'late'].map((name) => task(log, name));
    if (!write || !first || !second || !late) throw new Error('unreachable');

    const all = [gate.pass(write.run), gate.alone(first.run, () => log.push('reads cancelled'))];
    await settle();
    all.push(
        gate.pass(late.run),
        gate.alone(second.run, () => {}),
    );
    await settle();
    expect(log).toEqual(['write starts', 'reads cancelled']);
    write.finish();
    await settle();
    expect(log.slice(2)).toEqual(['write ends', 'first starts']);
    first.finish();
    late.finish();
    second.finish();
    await Promise.all(all);
    const position = (entry: string) => log.indexOf(entry);
    expect(position('late starts')).toBeGreaterThan(position('first ends'));
    const [from, to] = [position('second starts'), position('second ends')];
    expect(to).toBe(from + 1);
});

test('a failed request or step holds nobody up', async () => {
    const gate = new RequestGate(free);
    const failed = gate.pass(() => Promise.reject(new Error('request')));
    const step = gate.alone(
        () => Promise.reject(new Error('step')),
        () => {},
    );
    await expect(failed).rejects.toThrow('request');
    await expect(step).rejects.toThrow('step');
    await expect(gate.pass(() => Promise.resolve('next'))).resolves.toBe('next');
});

test('signing out does not wait for a slow request', async () => {
    const gate = new RequestGate(taken);
    void gate.pass(() => new Promise(() => {}));
    await expect(gate.inTurn(() => Promise.resolve('out'))).resolves.toBe('out');
});

test('a tab that never answers delays a step for 20 seconds and does not block it', async () => {
    vi.useFakeTimers();
    const run = vi.fn(() => Promise.resolve('done'));
    const step = new RequestGate(taken).alone(run, () => {});
    await vi.advanceTimersByTimeAsync(19_999);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(step).resolves.toBe('done');
    expect(run).toHaveBeenCalledTimes(1);
});
