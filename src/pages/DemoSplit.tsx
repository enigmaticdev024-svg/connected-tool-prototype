import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Info, Loader2, RefreshCw } from 'lucide-react';
import { ClientProvider, useSessionClient } from '../client/ClientContext';
import SessionView from '../components/SessionView';
import { createSession, isValidCode, loadIdentity, makeGuest, normalizeCode } from '../lib/session';
import type { Participant } from '../lib/types';
import { cx } from '../lib/format';

/**
 * Both sides of one session in a single window. Each side is a fully independent
 * client with its own transport connection, so this is real sync, not mirrored state.
 */
export default function DemoSplit() {
  const [params, setParams] = useSearchParams();

  const { code, host, guest } = useMemo(() => {
    const existing = normalizeCode(params.get('code') ?? '');
    if (isValidCode(existing)) {
      const host = loadIdentity(existing);
      const g = sessionStorage.getItem(`nexus:demo-guest:${existing}`);
      if (host && g) return { code: existing, host, guest: JSON.parse(g) as Participant };
    }
    const { code, host } = createSession('Partnership onboarding (demo)', 'Jordan Lee');
    const guest = makeGuest('Alex Kim');
    sessionStorage.setItem(`nexus:demo-guest:${code}`, JSON.stringify(guest));
    sessionStorage.setItem(`nexus:lobby:${code}`, '1');
    setTimeout(() => setParams({ code }, { replace: true }));
    return { code, host, guest };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hostClient = useSessionClient(code, host);
  const guestClient = useSessionClient(code, guest);
  const [mobileSide, setMobileSide] = useState<'host' | 'guest'>('host');

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-100 dark:bg-slate-950">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
        <Link to="/" className="icon-btn" aria-label="Back to start">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Split-screen demo</p>
          <p className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
            <Info size={12} /> Left: the primary user. Right: the third party. Each side is an independent live connection.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs md:hidden dark:bg-slate-800">
          {(['host', 'guest'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setMobileSide(s)}
              className={cx('rounded-lg px-3 py-1 font-medium', mobileSide === s ? 'bg-white shadow-sm dark:bg-slate-900' : 'text-slate-500')}
            >
              {s === 'host' ? 'Host' : 'Guest'}
            </button>
          ))}
        </div>
        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => window.location.assign('/demo')}>
          <RefreshCw size={14} /> New demo
        </button>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 p-3 md:grid-cols-2">
        {[
          { side: 'host' as const, client: hostClient, label: 'Primary user' },
          { side: 'guest' as const, client: guestClient, label: 'Third party' },
        ].map(({ side, client, label }) => (
          <div
            key={side}
            className={cx(
              'min-h-0 overflow-hidden rounded-2xl border shadow-sm',
              side === 'host' ? 'border-brand-200 dark:border-brand-500/30' : 'border-emerald-200 dark:border-emerald-500/30',
              mobileSide !== side && 'hidden md:block',
            )}
          >
            {client ? (
              <ClientProvider client={client}>
                <SessionView
                  compact
                  sound={false}
                  allowBot={false}
                  label={<span className="hidden text-[11px] text-slate-400 lg:inline">· {label}</span>}
                />
              </ClientProvider>
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400">
                <Loader2 className="animate-spin" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
