import { CloudOff, Loader2, RefreshCw, Wifi } from 'lucide-react';
import { useSnapshot } from '../client/ClientContext';
import { cx } from '../lib/format';

export default function ConnectionBadge() {
  const { status, latency, queued } = useSnapshot();

  const view = {
    connecting: { icon: <Loader2 size={13} className="animate-spin" />, label: 'Connecting', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
    live: { icon: <Wifi size={13} />, label: 'Live', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
    reconnecting: { icon: <RefreshCw size={13} className="animate-spin" />, label: 'Reconnecting', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
    offline: { icon: <CloudOff size={13} />, label: 'Offline', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  }[status];

  return (
    <span
      role="status"
      aria-live="polite"
      className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', view.cls)}
      title={latency !== null ? `Round-trip latency ${latency} ms` : undefined}
    >
      {status === 'live' && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
        </span>
      )}
      {status !== 'live' && view.icon}
      {view.label}
      {status === 'live' && latency !== null && <span className="font-mono font-normal opacity-70">{latency}ms</span>}
      {queued.size > 0 && <span className="font-normal opacity-80">· {queued.size} queued</span>}
    </span>
  );
}
