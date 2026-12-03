import { useState } from 'react';
import { Bot, Database, ExternalLink, FlaskConical, Wifi, WifiOff, X } from 'lucide-react';
import { useClient, useSnapshot } from '../client/ClientContext';
import { simulatedGuest } from '../client/SimulatedPeer';
import type { SessionClient } from '../client/SessionClient';
import { uid } from '../lib/session';
import { cx, inviteUrl } from '../lib/format';

/** Fill the session with realistic content so a demo never starts from a blank page. */
export function seedSampleData(client: SessionClient): void {
  const d = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  client.dispatch('field.update', { field: 'goal', value: 'Validate the connected workflow with two early stakeholders' });
  client.dispatch('field.update', { field: 'decision', value: 'Pilot with 5 users, then review' });
  client.dispatch('field.update', { field: 'followUp', value: d(7) });
  for (const text of ['Share onboarding pack', 'Confirm pilot participants', 'Review prototype feedback', 'Sign off scope']) {
    client.dispatch('checklist.add', { itemId: uid(), text });
  }
  client.dispatch('request.create', {
    requestId: uid(),
    title: 'Approve pilot budget',
    details: 'Covers hosting, test devices and two feedback workshops.',
    amount: 1200,
    due: d(3),
  });
  client.dispatch('msg.send', { text: 'I’ve added the brief, a checklist and a budget request to review.' });
}

export default function DemoControls({ allowBot = true, inHeader = false }: { allowBot?: boolean; inHeader?: boolean }) {
  const client = useClient();
  const { network, me, code, state } = useSnapshot();
  const [open, setOpen] = useState(false);
  const [botOn, setBotOn] = useState(() => simulatedGuest.isRunning(code));
  const isHost = me.role === 'host';

  const toggleBot = () => {
    if (botOn) simulatedGuest.stop(code);
    else simulatedGuest.start(code);
    setBotOn(!botOn);
  };

  return (
    <div className={cx('no-print z-30', inHeader ? 'relative' : 'absolute bottom-4 left-4')}>
      {open && (
        <div
          className={cx(
            'card w-72 animate-fade-in p-4 shadow-xl',
            inHeader && 'absolute right-0 top-11 z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto',
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="panel-title">
              <FlaskConical size={15} /> Test controls
            </p>
            <button className="icon-btn h-7 w-7" onClick={() => setOpen(false)} aria-label="Close test controls">
              <X size={15} />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <p className="label">Network ({me.name})</p>
              <button
                className={cx('btn w-full justify-between border', network.online ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300')}
                onClick={() => client.setNetwork({ online: !network.online })}
                aria-pressed={!network.online}
              >
                <span className="flex items-center gap-2">
                  {network.online ? <Wifi size={15} /> : <WifiOff size={15} />}
                  {network.online ? 'Online' : 'Offline (simulated)'}
                </span>
                <span className="text-xs opacity-70">{network.online ? 'Drop connection' : 'Reconnect'}</span>
              </button>
            </div>

            <div>
              <label className="label flex justify-between" htmlFor={`lat-${me.id}`}>
                <span>Added latency</span>
                <span className="font-mono">{network.latency} ms</span>
              </label>
              <input
                id={`lat-${me.id}`}
                type="range"
                min={0}
                max={2000}
                step={50}
                value={network.latency}
                onChange={(e) => client.setNetwork({ latency: Number(e.target.value) })}
                className="w-full accent-brand-600"
              />
              <div className="mt-1 flex gap-1">
                {[0, 150, 800].map((v) => (
                  <button key={v} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-slate-800" onClick={() => client.setNetwork({ latency: v })}>
                    {v === 0 ? 'LAN' : v === 150 ? '4G' : 'Poor'}
                  </button>
                ))}
              </div>
            </div>

            {isHost && allowBot && !state.endedAt && (
              <button className={cx('btn w-full justify-start border', botOn ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700')} onClick={toggleBot}>
                <Bot size={15} /> {botOn ? 'Simulated guest: on' : 'Add simulated guest'}
              </button>
            )}

            {!state.endedAt && (
              <button className="btn-secondary w-full justify-start" onClick={() => seedSampleData(client)}>
                <Database size={15} /> Seed sample data
              </button>
            )}

            {isHost && allowBot && (
              <a className="btn-secondary w-full justify-start" href={inviteUrl(code)} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Open guest in new tab
              </a>
            )}
          </div>
        </div>
      )}
      {inHeader ? (
        <button
          onClick={() => setOpen((o) => !o)}
          className={cx('icon-btn', open && 'bg-slate-100 dark:bg-slate-800', !network.online && 'text-rose-600')}
          aria-label="Test controls"
          aria-expanded={open}
          title="Test controls"
        >
          {network.online ? <FlaskConical size={18} /> : <WifiOff size={18} />}
        </button>
      ) : (
        !open && <button
          onClick={() => setOpen(true)}
          className={cx(
            'btn rounded-full border border-slate-200 bg-white/90 px-3 py-2 text-xs shadow-lg backdrop-blur hover:bg-white dark:border-slate-700 dark:bg-slate-900/90',
            !network.online && 'border-rose-300 text-rose-600',
          )}
          aria-label="Open test controls"
        >
          <FlaskConical size={14} /> Test controls
          {!network.online && <WifiOff size={13} />}
        </button>
      )}
    </div>
  );
}
