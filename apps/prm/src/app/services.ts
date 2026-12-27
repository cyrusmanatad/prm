import { focusManager } from '@tanstack/react-query';
import { createClient } from '../lib/http/client';
import { RequestGate } from '../lib/http/request-gate';
import { createTransport } from '../lib/http/transport';
import type { Services } from '../lib/session/context';
import { Session, type EndReason } from '../lib/session/session';
import { createTabs } from '../lib/session/tabs';
import { clearWithSession } from './clear-with-session';
import { createQueryClient } from './query-client';

/** Builds the client and the session for this browser tab, once. `navigator.locks` needs HTTPS or localhost. */
export function createServices(onEnd: (reason: EndReason) => void): Services {
    const queryClient = createQueryClient();
    const gate = new RequestGate(navigator.locks);
    const send = createTransport({
        origin: window.location.origin,
        fetch: (request, init) => window.fetch(request, init),
        cookies: () => document.cookie,
    });
    const tabs = createTabs(new BroadcastChannel('weavdash-session'));
    const session = new Session({ send, gate, queryClient, tabs, onEnd });
    clearWithSession(session);

    focusManager.subscribe((focused) => {
        if (focused) void session.reload();
    });
    window.addEventListener('pageshow', ({ persisted }) => {
        if (persisted) void session.recheck();
    });

    return { api: createClient(send, gate, session), session, queryClient };
}
