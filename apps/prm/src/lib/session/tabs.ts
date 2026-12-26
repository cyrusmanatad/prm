/**
 * `signed_out`: the person signed out in another tab.
 * `session_changed`: another tab did something that changes the session, or found that it had ended.
 * A message never carries data.
 */
export type TabMessage = 'signed_out' | 'session_changed';

export interface Tabs {
    notify(message: TabMessage): void;
    /** One listener. A tab does not hear itself. */
    listen(listener: (message: TabMessage) => void): void;
}

export function createTabs(channel: BroadcastChannel): Tabs {
    return {
        notify: (message) => channel.postMessage(message),
        listen: (listener) => {
            channel.onmessage = ({ data }: MessageEvent<unknown>) => {
                if (data === 'signed_out' || data === 'session_changed') listener(data);
            };
        },
    };
}
