import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Participant } from '../lib/types';
import { SessionClient, type ClientSnapshot } from './SessionClient';

const ClientContext = createContext<SessionClient | null>(null);

/** Gives a subtree its own live session client (the split demo mounts two). */
export function ClientProvider({ client, children }: { client: SessionClient; children: ReactNode }) {
  return <ClientContext.Provider value={client}>{children}</ClientContext.Provider>;
}

export function useClient(): SessionClient {
  const c = useContext(ClientContext);
  if (!c) throw new Error('useClient must be used inside <ClientProvider>');
  return c;
}

/** Re-renders whenever the client's state changes. */
export function useSnapshot(): ClientSnapshot {
  const c = useClient();
  return useSyncExternalStore(c.subscribe, c.getSnapshot);
}

/** Creates a client for (code, me), starts it on mount and stops it on unmount. */
export function useSessionClient(code: string, me: Participant | null): SessionClient | null {
  const [client, setClient] = useState<SessionClient | null>(null);
  useEffect(() => {
    if (!me) return;
    const c = new SessionClient(code, me);
    c.start();
    setClient(c);
    const onUnload = () => c.stop();
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      c.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, me?.id]);
  return client;
}
