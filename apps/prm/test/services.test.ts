import { focusManager } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';
import { createServices } from '../src/app/services';
import { A, Backend, ORIGIN, refusal } from './support/backend';

afterEach(() => {
    vi.unstubAllGlobals();
    focusManager.setFocused(undefined);
});

test('the browser is connected: cookie, focus and the page cache', async () => {
    const backend = new Backend();
    const page = Object.assign(new EventTarget(), { location: { origin: ORIGIN }, fetch: backend.fetch });
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=from-the-page' });
    const onEnd = vi.fn();
    const { session } = createServices(onEnd);
    const loads = () => backend.sent('GET /session/context').length;

    await session.start(A);
    expect(backend.requests[0]?.headers.get('X-XSRF-TOKEN')).toBe('from-the-page');

    focusManager.setFocused(false);
    expect(loads()).toBe(1);
    focusManager.setFocused(true);
    await vi.waitFor(() => expect(loads()).toBe(2));

    page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    expect(session.getState().status).toBe('signed_in');
    backend.on('GET /session/context', () => refusal('unauthenticated', 401));
    page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(session.getState().status).toBe('loading');
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalledWith('session_ended'));
});
