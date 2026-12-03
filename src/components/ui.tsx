import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { initials } from '../lib/session';
import type { Participant } from '../lib/types';
import { cx } from '../lib/format';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <img src="/icon.svg" alt="" className="h-7 w-7" />
      <span>
        Nexus<span className="text-brand-600 dark:text-brand-400">Link</span>
      </span>
    </span>
  );
}

export function Avatar({
  participant,
  size = 'md',
  online,
  ring,
}: {
  participant?: Participant;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
  ring?: boolean;
}) {
  const dims = { sm: 'h-6 w-6 text-[10px]', md: 'h-8 w-8 text-xs', lg: 'h-11 w-11 text-sm' }[size];
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={cx(
          'inline-flex items-center justify-center rounded-full font-semibold text-white',
          dims,
          ring && 'ring-2 ring-white dark:ring-slate-900',
        )}
        style={{ background: participant?.color ?? '#94a3b8' }}
        title={participant?.name}
        aria-hidden
      >
        {initials(participant?.name ?? '?')}
      </span>
      {online !== undefined && (
        <span
          className={cx(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900',
            online ? 'bg-emerald-500' : 'bg-slate-400',
          )}
        />
      )}
    </span>
  );
}

export function RoleChip({ role }: { role: Participant['role'] }) {
  return (
    <span
      className={cx(
        'chip',
        role === 'host'
          ? 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
      )}
    >
      {role === 'host' ? 'Host' : 'Guest'}
    </span>
  );
}

export function EmptyState({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
        {icon}
      </div>
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{title}</p>
      {hint && <p className="max-w-xs text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

/** Accessible overlay: Esc closes it and focus moves inside on open. */
export function Overlay({
  open,
  onClose,
  title,
  children,
  side = 'center',
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: 'center' | 'right';
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-40 flex animate-fade-in" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-full flex-col bg-white shadow-2xl outline-none dark:bg-slate-900',
          side === 'right'
            ? 'ml-auto h-full w-full max-w-md border-l border-slate-200 dark:border-slate-800'
            : cx('m-auto w-[calc(100%-2rem)] rounded-2xl', wide ? 'max-w-2xl' : 'max-w-md'),
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
