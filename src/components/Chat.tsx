import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowDown, Check, CheckCheck, Clock, FileText, MessageSquareText, Paperclip, Send, X } from 'lucide-react';
import { useClient, useSnapshot } from '../client/ClientContext';
import { cx, formatBytes, formatTime } from '../lib/format';
import type { Attachment, Message } from '../lib/types';
import { Avatar, EmptyState } from './ui';
import { useCounterparts } from './PresenceBar';

const MAX_FILE = 750 * 1024; // data URLs go into localStorage, so keep files small
const QUICK_REPLIES = ['Sounds good 👍', 'Can you clarify?', 'I’ll get back to you shortly.'];

type Receipt = 'queued' | 'sent' | 'delivered' | 'read';

export default function Chat({ visible = true }: { visible?: boolean }) {
  const client = useClient();
  const { state, me, peers, queued } = useSnapshot();
  const others = useCounterparts();
  const typers = others.filter((o) => o.typing);
  const ended = !!state.endedAt;

  const listRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [text, setText] = useState('');
  const [file, setFile] = useState<Attachment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const typingRef = useRef<{ on: boolean; timer?: ReturnType<typeof setTimeout> }>({ on: false });

  const msgIndex = useMemo(() => new Map(state.messages.map((m, i) => [m.id, i])), [state.messages]);

  const receiptFor = (m: Message, i: number): Receipt => {
    if (queued.has(m.id)) return 'queued';
    const readByOther = Object.entries(state.reads).some(
      ([pid, upTo]) => pid !== me.id && (msgIndex.get(upTo) ?? -1) >= i,
    );
    if (readByOther) return 'read';
    if (Object.values(peers).some((p) => p.ackTs >= m.ts)) return 'delivered';
    return 'sent';
  };

  // Mark messages read while the chat is on screen and the tab is visible.
  useEffect(() => {
    if (!visible) return;
    const mark = () => document.visibilityState === 'visible' && client.markRead();
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [visible, state.messages.length, client]);

  // Keep the view pinned to the newest message unless the user scrolled up.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottom) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.messages.length, typers.length, visible]);

  const onScroll = () => {
    const el = listRef.current;
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 60);
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const stopTyping = () => {
    clearTimeout(typingRef.current.timer);
    if (typingRef.current.on) client.setTyping(false);
    typingRef.current.on = false;
  };

  const onChange = (v: string) => {
    setText(v);
    if (!typingRef.current.on && v.trim()) {
      client.setTyping(true);
      typingRef.current.on = true;
    }
    clearTimeout(typingRef.current.timer);
    typingRef.current.timer = setTimeout(stopTyping, 2000);
  };

  const send = (override?: string) => {
    const body = (override ?? text).trim();
    if ((!body && !file) || ended) return;
    client.dispatch('msg.send', { text: body, attachment: file ?? undefined });
    setText('');
    setFile(null);
    stopTyping();
    setAtBottom(true);
    requestAnimationFrame(scrollToBottom);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const onPickFile = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (f.size > MAX_FILE) {
      setError(`“${f.name}” is ${formatBytes(f.size)}. The prototype limit is ${formatBytes(MAX_FILE)}.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setFile({ name: f.name, size: f.size, mime: f.type, url: String(reader.result) });
    reader.readAsDataURL(f);
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div
        ref={listRef}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        className="scroll-thin flex-1 space-y-1 overflow-y-auto px-4 py-4"
      >
        {state.messages.length === 0 && (
          <EmptyState icon={<MessageSquareText size={20} />} title="No messages yet" hint="Say hello. Messages sync instantly to the other side." />
        )}
        {state.messages.map((m, i) => {
          const mine = m.author === me.id;
          const author = state.participants[m.author];
          const prev = state.messages[i - 1];
          const grouped = prev && prev.author === m.author && m.ts - prev.ts < 120000;
          const receipt = mine ? receiptFor(m, i) : null;
          return (
            <div key={m.id} className={cx('flex animate-fade-in gap-2', mine ? 'justify-end' : 'justify-start', !grouped && 'pt-2')}>
              {!mine && <span className="w-6 shrink-0">{!grouped && <Avatar participant={author} size="sm" />}</span>}
              <div className={cx('flex max-w-[80%] flex-col', mine ? 'items-end' : 'items-start')}>
                {!grouped && !mine && <span className="mb-0.5 px-1 text-[11px] font-medium text-slate-500">{author?.name}</span>}
                <div
                  className={cx(
                    'rounded-2xl px-3 py-2 text-sm shadow-sm',
                    mine
                      ? 'rounded-br-md bg-brand-600 text-white'
                      : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100',
                  )}
                >
                  {m.attachment && <AttachmentView a={m.attachment} mine={mine} />}
                  {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                </div>
                <span className="mt-0.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                  {formatTime(m.ts)}
                  {receipt && <ReceiptIcon r={receipt} />}
                </span>
              </div>
            </div>
          );
        })}

        {typers.length > 0 && (
          <div className="flex animate-fade-in items-center gap-2 pt-2" aria-label={`${typers[0].participant.name} is typing`}>
            <Avatar participant={typers[0].participant} size="sm" />
            <div className="flex gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
              {[0, 150, 300].map((d) => (
                <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {!atBottom && (
        <button onClick={scrollToBottom} className="btn-secondary absolute bottom-36 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-xs shadow-md">
          <ArrowDown size={13} /> Newest
        </button>
      )}

      <div className="border-t border-slate-100 p-3 dark:border-slate-800">
        {!ended && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto scroll-thin">
            {QUICK_REPLIES.map((q) => (
              <button key={q} onClick={() => send(q)} className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                {q}
              </button>
            ))}
          </div>
        )}
        {error && <p className="mb-2 text-xs text-rose-600">{error}</p>}
        {file && (
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
            <FileText size={14} className="shrink-0" />
            <span className="truncate">{file.name}</span>
            <span className="text-slate-400">{formatBytes(file.size)}</span>
            <button className="ml-auto text-slate-400 hover:text-slate-700" onClick={() => setFile(null)} aria-label="Remove attachment">
              <X size={14} />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label className={cx('icon-btn shrink-0 cursor-pointer', ended && 'pointer-events-none opacity-50')} aria-label="Attach a file">
            <Paperclip size={18} />
            <input type="file" className="sr-only" onChange={(e) => { onPickFile(e.target.files?.[0]); e.target.value = ''; }} disabled={ended} />
          </label>
          <textarea
            className="input max-h-32 min-h-[40px] resize-none"
            rows={1}
            placeholder={ended ? 'Session has ended' : 'Write a message…'}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={stopTyping}
            disabled={ended}
            aria-label="Message"
          />
          <button className="btn-primary h-10 w-10 shrink-0 p-0" onClick={() => send()} disabled={ended || (!text.trim() && !file)} aria-label="Send">
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

function ReceiptIcon({ r }: { r: Receipt }) {
  const map = {
    queued: { icon: <Clock size={12} />, label: 'Queued: will send on reconnect', cls: 'text-amber-500' },
    sent: { icon: <Check size={12} />, label: 'Sent', cls: '' },
    delivered: { icon: <CheckCheck size={12} />, label: 'Delivered', cls: '' },
    read: { icon: <CheckCheck size={12} />, label: 'Read', cls: 'text-sky-500' },
  }[r];
  return (
    <span className={cx('inline-flex', map.cls)} title={map.label} aria-label={map.label}>
      {map.icon}
    </span>
  );
}

function AttachmentView({ a, mine }: { a: Attachment; mine: boolean }) {
  if (a.mime.startsWith('image/')) {
    return (
      <a href={a.url} download={a.name} className="mb-1 block">
        <img src={a.url} alt={a.name} className="max-h-48 rounded-lg object-cover" />
      </a>
    );
  }
  return (
    <a
      href={a.url}
      download={a.name}
      className={cx(
        'mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs',
        mine ? 'bg-white/15 hover:bg-white/25' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700',
      )}
    >
      <FileText size={14} />
      <span className="max-w-[12rem] truncate font-medium">{a.name}</span>
      <span className="opacity-70">{formatBytes(a.size)}</span>
    </a>
  );
}
