import type { ReactNode } from 'react';
import {
  Check,
  CircleSlash,
  ClipboardList,
  FilePlus2,
  Flag,
  ListPlus,
  Lock,
  LockOpen,
  LogIn,
  LogOut,
  MessageCircle,
  MessageSquareText,
  PencilLine,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { formatTime } from '../lib/format';
import type { Participant, SessionEvent } from '../lib/types';

export type Tone = 'neutral' | 'brand' | 'success' | 'warn' | 'danger';

export interface Described {
  icon: ReactNode;
  text: string;
  tone: Tone;
}

const FIELD_LABEL = { goal: 'the goal', decision: 'the key decision', followUp: 'the follow-up date', notes: 'the shared notes' } as const;
const S = 14;

/** Turn a raw event into a human-readable line, used by the timeline, the toasts and the export. */
export function describe(e: SessionEvent, people: Record<string, Participant>, meId?: string, requestTitle?: (id: string) => string | undefined): Described {
  const who = e.author === meId ? 'You' : people[e.author]?.name ?? 'Someone';
  const req = (id: string) => `“${requestTitle?.(id) ?? 'a request'}”`;
  switch (e.type) {
    case 'session.create':
      return { icon: <Sparkles size={S} />, text: `${who} created the session “${e.payload.title}”`, tone: 'brand' };
    case 'participant.join':
      return { icon: <LogIn size={S} />, text: `${e.payload.participant.id === meId ? 'You' : e.payload.participant.name} joined as ${e.payload.participant.role}`, tone: 'success' };
    case 'participant.leave':
      return { icon: <LogOut size={S} />, text: `${who} left the session`, tone: 'neutral' };
    case 'msg.send':
      return {
        icon: e.payload.attachment ? <FilePlus2 size={S} /> : <MessageSquareText size={S} />,
        text: e.payload.attachment ? `${who} shared “${e.payload.attachment.name}”` : `${who}: ${truncate(e.payload.text, 80)}`,
        tone: 'neutral',
      };
    case 'msg.read':
      return { icon: <Check size={S} />, text: `${who} read messages`, tone: 'neutral' };
    case 'checklist.add':
      return { icon: <ListPlus size={S} />, text: `${who} added “${e.payload.text}” to the checklist`, tone: 'neutral' };
    case 'checklist.toggle':
      return { icon: <Check size={S} />, text: `${who} ${e.payload.done ? 'completed' : 'reopened'} a checklist item`, tone: e.payload.done ? 'success' : 'neutral' };
    case 'checklist.remove':
      return { icon: <Trash2 size={S} />, text: `${who} removed a checklist item`, tone: 'neutral' };
    case 'field.update':
      return { icon: <PencilLine size={S} />, text: `${who} edited ${FIELD_LABEL[e.payload.field]}`, tone: 'neutral' };
    case 'request.create':
      return { icon: <ClipboardList size={S} />, text: `${who} sent a request: “${e.payload.title}”`, tone: 'warn' };
    case 'request.respond': {
      const map = {
        approved: { icon: <Check size={S} />, verb: 'approved', tone: 'success' as const },
        rejected: { icon: <X size={S} />, verb: 'rejected', tone: 'danger' as const },
        changes: { icon: <RotateCcw size={S} />, verb: 'requested changes on', tone: 'warn' as const },
      }[e.payload.status];
      return { icon: map.icon, text: `${who} ${map.verb} ${req(e.payload.requestId)}`, tone: map.tone };
    }
    case 'request.withdraw':
      return { icon: <Undo2 size={S} />, text: `${who} withdrew ${req(e.payload.requestId)}`, tone: 'neutral' };
    case 'request.comment':
      return { icon: <MessageCircle size={S} />, text: `${who} commented on ${req(e.payload.requestId)}`, tone: 'neutral' };
    case 'workspace.lock':
      return { icon: e.payload.locked ? <Lock size={S} /> : <LockOpen size={S} />, text: `${who} ${e.payload.locked ? 'locked' : 'unlocked'} the workspace`, tone: 'warn' };
    case 'session.end':
      return { icon: <Flag size={S} />, text: `${who} ended the session`, tone: 'danger' };
    default:
      return { icon: <CircleSlash size={S} />, text: 'Unknown event', tone: 'neutral' };
  }
}

/** Events worth showing in an audit trail. Read receipts are dropped and runs of field edits are collapsed. */
export function auditEvents(events: SessionEvent[]): SessionEvent[] {
  const out: SessionEvent[] = [];
  for (const e of events) {
    if (e.type === 'msg.read') continue;
    const last = out[out.length - 1];
    if (
      e.type === 'field.update' &&
      last?.type === 'field.update' &&
      last.author === e.author &&
      last.payload.field === e.payload.field &&
      e.ts - last.ts < 60000
    ) {
      out[out.length - 1] = e;
      continue;
    }
    out.push(e);
  }
  return out;
}

export const TONE_CLS: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  brand: 'bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
  success: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  warn: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  danger: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
};

export default function Timeline({
  events,
  people,
  meId,
  newestFirst = true,
}: {
  events: SessionEvent[];
  people: Record<string, Participant>;
  meId?: string;
  newestFirst?: boolean;
}) {
  const titles = new Map<string, string>();
  for (const e of events) if (e.type === 'request.create') titles.set(e.payload.requestId, e.payload.title);
  const list = auditEvents(events);
  if (newestFirst) list.reverse();

  return (
    <ol className="relative space-y-3 px-5 py-4">
      <span className="absolute bottom-4 left-[33px] top-4 w-px bg-slate-200 dark:bg-slate-800" aria-hidden />
      {list.map((e) => {
        const d = describe(e, people, meId, (id) => titles.get(id));
        return (
          <li key={e.id} className="relative flex gap-3">
            <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 ${TONE_CLS[d.tone]}`}>
              {d.icon}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="break-words text-sm text-slate-700 dark:text-slate-200">{d.text}</p>
              <p className="text-[11px] text-slate-400">{formatTime(e.ts)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
