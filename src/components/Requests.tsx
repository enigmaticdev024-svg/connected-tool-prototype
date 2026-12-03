import { useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  CircleDollarSign,
  ClipboardCheck,
  MessageCircle,
  Plus,
  RotateCcw,
  Send,
  Undo2,
  X,
} from 'lucide-react';
import { useClient, useSnapshot } from '../client/ClientContext';
import { formatMoney } from '../client/SimulatedPeer';
import { uid } from '../lib/session';
import { cx, timeAgo } from '../lib/format';
import type { ApprovalRequest, RequestStatus } from '../lib/types';
import { Avatar, EmptyState } from './ui';

const STATUS: Record<RequestStatus, { label: string; cls: string }> = {
  pending: { label: 'Awaiting response', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  approved: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  changes: { label: 'Changes requested', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  withdrawn: { label: 'Withdrawn', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
};

const isOpen = (r: ApprovalRequest) => r.status === 'pending' || r.status === 'changes';

/** Requests that are waiting on *me*. */
export function useAwaitingMe(): number {
  const { state, me } = useSnapshot();
  return state.requests.filter((r) => r.author !== me.id && r.status === 'pending').length;
}

export default function Requests() {
  const { state, me } = useSnapshot();
  const [composing, setComposing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'mine' | 'sent'>('all');
  const ended = !!state.endedAt;

  const list = [...state.requests]
    .filter((r) => (filter === 'mine' ? r.author !== me.id && isOpen(r) : filter === 'sent' ? r.author === me.id : true))
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || b.ts - a.ts);

  const awaiting = useAwaitingMe();

  return (
    <div className="scroll-thin h-full space-y-3 overflow-y-auto p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs dark:bg-slate-800/60" role="tablist">
          {(
            [
              ['all', 'All'],
              ['mine', `Needs you${awaiting ? ` · ${awaiting}` : ''}`],
              ['sent', 'Sent'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={cx(
                'rounded-lg px-2.5 py-1 font-medium transition',
                filter === k ? 'bg-white shadow-sm dark:bg-slate-900' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {!ended && !composing && (
          <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setComposing(true)}>
            <Plus size={14} /> New request
          </button>
        )}
      </div>

      {composing && <NewRequest onClose={() => setComposing(false)} />}

      {list.length === 0 && !composing ? (
        <EmptyState
          icon={<ClipboardCheck size={20} />}
          title={filter === 'mine' ? 'Nothing waiting on you' : 'No requests yet'}
          hint="Send a structured request (an approval, a sign-off, a quote) for the other party to act on."
        />
      ) : (
        list.map((r) => <RequestCard key={r.id} r={r} />)
      )}
    </div>
  );
}

function NewRequest({ onClose }: { onClose: () => void }) {
  const client = useClient();
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const n = amount ? Number(amount) : undefined;
    client.dispatch('request.create', {
      requestId: uid(),
      title: title.trim(),
      details: details.trim(),
      amount: n !== undefined && Number.isFinite(n) ? n : undefined,
      due: due || undefined,
    });
    onClose();
  };

  return (
    <form onSubmit={submit} className="card animate-fade-in space-y-3 border-brand-200 p-4 dark:border-brand-500/30">
      <div className="flex items-center justify-between">
        <p className="panel-title">New request</p>
        <button type="button" className="icon-btn h-7 w-7" onClick={onClose} aria-label="Cancel">
          <X size={15} />
        </button>
      </div>
      <input className="input" placeholder="Title, e.g. Approve phase 1 budget" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus aria-label="Request title" />
      <textarea className="input resize-none" rows={2} placeholder="Details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} aria-label="Request details" />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="req-amount">Amount (USD, optional)</label>
          <input id="req-amount" className="input" type="number" min="0" step="1" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="req-due">Due date (optional)</label>
          <input id="req-due" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      <button className="btn-primary w-full" disabled={!title.trim()}>
        <Send size={14} /> Send for approval
      </button>
    </form>
  );
}

function RequestCard({ r }: { r: ApprovalRequest }) {
  const client = useClient();
  const { state, me } = useSnapshot();
  const [comment, setComment] = useState('');
  const [showThread, setShowThread] = useState(false);
  const author = state.participants[r.author];
  const mine = r.author === me.id;
  const ended = !!state.endedAt;
  const canRespond = !mine && isOpen(r) && !ended;
  const needsMe = !mine && r.status === 'pending';
  const st = STATUS[r.status];

  const respond = (status: 'approved' | 'rejected' | 'changes') => {
    client.dispatch('request.respond', { requestId: r.id, status, comment: comment.trim() || undefined });
    setComment('');
  };

  const addComment = () => {
    if (!comment.trim()) return;
    client.dispatch('request.comment', { requestId: r.id, text: comment.trim() });
    setComment('');
    setShowThread(true);
  };

  return (
    <article
      key={`${r.id}-${r.status}`}
      className={cx(
        'card animate-fade-in p-4',
        needsMe && 'border-amber-300 ring-2 ring-amber-200/60 dark:border-amber-500/40 dark:ring-amber-500/10',
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar participant={author} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold">{r.title}</h4>
            <span className={cx('chip', st.cls)}>{st.label}</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {mine ? 'You' : author?.name} · {timeAgo(r.ts)}
            {r.respondedBy && r.respondedAt && (
              <> · {STATUS[r.status].label.toLowerCase()} by {r.respondedBy === me.id ? 'you' : state.participants[r.respondedBy]?.name}</>
            )}
          </p>
        </div>
      </div>

      {r.details && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{r.details}</p>}

      {(r.amount !== undefined || r.due) && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {r.amount !== undefined && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
              <CircleDollarSign size={13} /> {formatMoney(r.amount)}
            </span>
          )}
          {r.due && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
              <CalendarDays size={13} /> Due {new Date(r.due + 'T00:00').toLocaleDateString(undefined, { dateStyle: 'medium' })}
            </span>
          )}
        </div>
      )}

      {r.comments.length > 2 && (
        <button className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200" onClick={() => setShowThread((s) => !s)}>
          <MessageCircle size={13} /> {showThread ? 'Show latest' : `Show all ${r.comments.length} comments`}
        </button>
      )}
      {r.comments.length > 0 && (
        <ul className="mt-2 space-y-2 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
          {(showThread ? r.comments : r.comments.slice(-2)).map((c) => (
            <li key={c.id} className="text-xs">
              <span className="font-semibold">{c.author === me.id ? 'You' : state.participants[c.author]?.name}</span>{' '}
              <span className="text-slate-400">{timeAgo(c.ts)}</span>
              <p className="text-slate-600 dark:text-slate-300">{c.text}</p>
            </li>
          ))}
        </ul>
      )}

      {!ended && r.status !== 'withdrawn' && (
        <div className="mt-3 space-y-2">
          <input
            className="input py-1.5 text-xs"
            placeholder={canRespond ? 'Add a note with your response (optional)' : 'Add a comment…'}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !canRespond && addComment()}
            aria-label="Comment"
          />
          <div className="flex flex-wrap gap-2">
            {canRespond && (
              <>
                <button className="btn-success px-3 py-1.5 text-xs" onClick={() => respond('approved')}>
                  <Check size={14} /> Approve
                </button>
                <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => respond('changes')}>
                  <RotateCcw size={14} /> Request changes
                </button>
                <button className="btn-secondary px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400" onClick={() => respond('rejected')}>
                  <X size={14} /> Reject
                </button>
              </>
            )}
            {(!canRespond || comment.trim()) && (
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={addComment} disabled={!comment.trim()}>
                <MessageCircle size={14} /> Comment
              </button>
            )}
            {mine && isOpen(r) && (
              <button className="btn-ghost ml-auto px-3 py-1.5 text-xs" onClick={() => client.dispatch('request.withdraw', { requestId: r.id })}>
                <Undo2 size={14} /> Withdraw
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
