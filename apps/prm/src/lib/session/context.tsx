import type { QueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { ApiClient } from '../http/client';
import type { OpenWorkspace, Session, SessionState } from './session';

export interface Services {
    api: ApiClient;
    session: Session;
    queryClient: QueryClient;
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
    return <ServicesContext value={services}>{children}</ServicesContext>;
}

export function useServices(): Services {
    const services = useContext(ServicesContext);
    if (!services) throw new Error('useServices needs a ServicesProvider above it.');
    return services;
}

export function useSession(): SessionState {
    const { session } = useServices();
    return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}

/** Only for screens inside an open workspace. */
export function useWorkspace(): OpenWorkspace {
    const state = useSession();
    if (state.status !== 'signed_in' || !state.workspace) throw new Error('No workspace is open.');
    return state.workspace;
}

/**
 * For the answer to a write that comes after the role has changed: whether it is still the same visit to the workspace.
 * If not, nothing of the answer may be shown.
 */
export function useIsSameVisit(): () => boolean {
    const { session } = useServices();
    const { visit } = useWorkspace();
    return useCallback(() => {
        const state = session.getState();
        return state.status === 'signed_in' && state.workspace?.visit === visit;
    }, [session, visit]);
}
