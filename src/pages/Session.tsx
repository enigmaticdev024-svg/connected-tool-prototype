import { useEffect, useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ClientProvider, useSessionClient, useSnapshot } from '../client/ClientContext';
import SessionView, { useUnreadCount } from '../components/SessionView';
import { useAwaitingMe } from '../components/Requests';
import { loadIdentity, normalizeCode } from '../lib/session';

export default function Session() {
  const code = normalizeCode(useParams().code ?? '');
  const me = useMemo(() => loadIdentity(code), [code]);
  const client = useSessionClient(code, me);

  if (!me) return <Navigate to={`/join/${code}`} replace />;
  if (!client) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 size={16} className="animate-spin" /> Connecting to session {code}…
      </div>
    );
  }
  return (
    <ClientProvider client={client}>
      <TitleBadge />
      <div className="h-[100dvh]">
        <SessionView />
      </div>
    </ClientProvider>
  );
}

/** "(3) Project kickoff · Nexus Link": the tab title shows what needs attention. */
function TitleBadge() {
  const { state } = useSnapshot();
  const n = useUnreadCount() + useAwaitingMe();
  useEffect(() => {
    document.title = `${n ? `(${n}) ` : ''}${state.title} · Nexus Link`;
    return () => {
      document.title = 'Nexus Link';
    };
  }, [n, state.title]);
  return null;
}
