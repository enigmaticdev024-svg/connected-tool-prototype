import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Bot, Check, Copy, ExternalLink, Users } from 'lucide-react';
import { useSnapshot } from '../client/ClientContext';
import { simulatedGuest } from '../client/SimulatedPeer';
import { inviteUrl } from '../lib/format';

/** Invite details: code, link, QR, plus quick ways to bring in a third party for a demo. */
export function InviteCard({ onDone }: { onDone?: () => void }) {
  const { code } = useSnapshot();
  const url = inviteUrl(code);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const copy = async (what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(what === 'code' ? code : url);
    } catch {
      /* clipboard blocked; the value is visible anyway */
    }
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700">
          <QRCodeSVG value={url} size={132} level="M" fgColor="#1e1b4b" />
        </div>
        <div className="flex-1 space-y-3 text-center sm:text-left">
          <div>
            <p className="label">Session code</p>
            <button
              onClick={() => copy('code')}
              className="group inline-flex items-center gap-2 font-mono text-3xl font-bold tracking-[0.3em] text-slate-900 dark:text-white"
              aria-label={`Copy session code ${code}`}
            >
              {code}
              {copied === 'code' ? <Check size={18} className="text-emerald-500" /> : <Copy size={16} className="text-slate-400 group-hover:text-slate-600" />}
            </button>
          </div>
          <div>
            <p className="label">Invite link</p>
            <div className="flex gap-2">
              <input className="input font-mono text-xs" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Invite link" />
              <button className="btn-secondary shrink-0" onClick={() => copy('link')}>
                {copied === 'link' ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
                {copied === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
        <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">No one to invite right now? For a demo:</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <a className="btn-secondary" href={url} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> Open guest in new tab
          </a>
          <button
            className="btn-secondary"
            onClick={() => {
              simulatedGuest.start(code);
              onDone?.();
            }}
          >
            <Bot size={15} /> Add simulated guest
          </button>
        </div>
      </div>
    </div>
  );
}

/** Full-panel waiting room, shown to the host until the first guest connects. */
export function Lobby({ onSkip }: { onSkip: () => void }) {
  const { state } = useSnapshot();
  return (
    <div className="flex h-full items-start justify-center overflow-y-auto p-4 sm:items-center">
      <div className="card w-full max-w-xl animate-fade-in overflow-hidden">
        <div className="relative flex flex-col items-center gap-3 bg-gradient-to-br from-brand-600 to-emerald-500 px-6 py-7 text-center text-white">
          <div className="relative flex h-14 w-14 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/30" />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white/20 backdrop-blur">
              <Users size={24} />
            </span>
          </div>
          <div>
            <h2 className="text-lg font-semibold">{state.title}</h2>
            <p className="text-sm text-white/80">Waiting for the other party to join…</p>
          </div>
        </div>
        <InviteCard onDone={onSkip} />
        <div className="border-t border-slate-100 px-5 py-3 text-right dark:border-slate-800">
          <button className="btn-ghost" onClick={onSkip}>
            Go to the workspace →
          </button>
        </div>
      </div>
    </div>
  );
}
