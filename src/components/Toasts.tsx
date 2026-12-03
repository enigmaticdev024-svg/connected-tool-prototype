import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useClient } from '../client/ClientContext';
import { cx, playBlip } from '../lib/format';
import type { EventType } from '../lib/types';
import { describe, TONE_CLS, type Described } from './Timeline';

/** Events that are too chatty to raise a toast. */
const QUIET: EventType[] = ['msg.read', 'field.update', 'checklist.remove'];

interface Toast extends Described {
  id: string;
}

/**
 * Pop-up notifications for incoming events, with an optional sound.
 * Chat messages are skipped while the chat is on screen.
 */
export default function Toasts({ chatVisible, sound }: { chatVisible: boolean; sound: boolean }) {
  const client = useClient();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const prefs = useRef({ chatVisible, sound });
  prefs.current = { chatVisible, sound };

  useEffect(() => {
    return client.onNotify(({ event }) => {
      if (QUIET.includes(event.type)) return;
      if (event.type === 'msg.send' && prefs.current.chatVisible) {
        if (prefs.current.sound && document.visibilityState !== 'visible') playBlip();
        return;
      }
      const s = client.getSnapshot().state;
      const d = describe(event, s.participants, client.me.id, (id) => s.requests.find((r) => r.id === id)?.title);
      const toast = { ...d, id: event.id };
      setToasts((t) => [...t.slice(-1), toast]);
      if (prefs.current.sound) playBlip();
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== toast.id)), 4000);
    });
  }, [client]);

  return (
    <div className="pointer-events-none absolute right-3 top-16 z-50 flex w-[min(22rem,calc(100%-1.5rem))] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="card pointer-events-auto flex animate-fade-in items-start gap-3 p-3 shadow-lg">
          <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', TONE_CLS[t.tone])}>{t.icon}</span>
          <p className="flex-1 pt-1 text-sm">{t.text}</p>
          <button className="text-slate-400 hover:text-slate-700" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
