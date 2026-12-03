import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckSquare, ListChecks, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { useClient, useSnapshot } from '../client/ClientContext';
import { uid } from '../lib/session';
import { cx, timeAgo } from '../lib/format';
import type { SharedField } from '../lib/types';
import { EmptyState } from './ui';

const RECENT_MS = 2500;

/** True while a change made by someone else is fresh enough to highlight. */
function useRecentRemote(updatedBy: string | undefined, updatedAt: number | undefined): boolean {
  const { me } = useSnapshot();
  const [, force] = useState(0);
  const fresh = !!updatedBy && updatedBy !== me.id && !!updatedAt && Date.now() - updatedAt < RECENT_MS;
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => force((n) => n + 1), RECENT_MS);
    return () => clearTimeout(t);
  }, [fresh, updatedAt]);
  return fresh;
}

export default function Workspace() {
  const client = useClient();
  const { state, me } = useSnapshot();
  const isHost = me.role === 'host';
  const readOnly = !!state.endedAt || (state.locked && !isHost);

  return (
    <div className="scroll-thin h-full space-y-5 overflow-y-auto p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Both sides edit this space live. Changes from the other party flash <span className="font-medium text-emerald-600">green</span>.
        </p>
        {isHost && !state.endedAt ? (
          <button
            className={cx('btn-secondary shrink-0 px-2.5 py-1.5 text-xs', state.locked && 'border-amber-300 text-amber-700 dark:text-amber-300')}
            onClick={() => client.dispatch('workspace.lock', { locked: !state.locked })}
            title="Lock to stop the guest from editing"
          >
            {state.locked ? <Lock size={13} /> : <LockOpen size={13} />}
            {state.locked ? 'Locked' : 'Lock'}
          </button>
        ) : (
          state.locked && (
            <span className="chip shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <Lock size={11} /> Locked by host
            </span>
          )
        )}
      </div>

      <section className="card p-4">
        <h3 className="panel-title mb-3">Shared brief</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FieldEditor field="goal" label="Goal" placeholder="What are we trying to achieve?" readOnly={readOnly} className="sm:col-span-2" />
          <FieldEditor field="decision" label="Key decision" placeholder="What did we agree?" readOnly={readOnly} />
          <FieldEditor field="followUp" label="Follow-up date" type="date" readOnly={readOnly} />
          <FieldEditor field="notes" label="Shared notes" placeholder="Type together, live…" multiline readOnly={readOnly} className="sm:col-span-2" />
        </div>
      </section>

      <Checklist readOnly={readOnly} />
    </div>
  );
}

function FieldEditor({
  field,
  label,
  placeholder,
  type = 'text',
  multiline,
  readOnly,
  className,
}: {
  field: SharedField;
  label: string;
  placeholder?: string;
  type?: string;
  multiline?: boolean;
  readOnly: boolean;
  className?: string;
}) {
  const client = useClient();
  const { state, me } = useSnapshot();
  const fv = state.fields[field];
  const [draft, setDraft] = useState(fv.value);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = useRecentRemote(fv.updatedBy, fv.updatedAt);
  const editor = fv.updatedBy ? state.participants[fv.updatedBy] : undefined;

  // Apply remote values, keeping the caret where it was if we are focused.
  useEffect(() => {
    if (fv.updatedBy === me.id && pending.current) return; // our own echo while still typing
    if (fv.value === draft) return;
    const el = ref.current;
    const focused = el && document.activeElement === el;
    const pos = focused ? el.selectionStart : null;
    setDraft(fv.value);
    if (focused && pos !== null && type === 'text') {
      requestAnimationFrame(() => el.setSelectionRange(Math.min(pos, fv.value.length), Math.min(pos, fv.value.length)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fv.value, fv.updatedAt]);

  const onChange = (value: string) => {
    setDraft(value);
    // Throttle with a trailing send: live enough to feel real-time without flooding the log.
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      pending.current = null;
      client.dispatch('field.update', { field, value });
    }, 250);
  };

  const common = {
    ref,
    id: `f-${field}`,
    className: cx('input', flash && 'remote-flash border-emerald-400 dark:border-emerald-500'),
    value: draft,
    placeholder,
    disabled: readOnly,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <label className="label" htmlFor={`f-${field}`}>{label}</label>
        {editor && fv.updatedAt && (
          <span className={cx('truncate text-[10px]', flash ? 'font-medium text-emerald-600' : 'text-slate-400')}>
            {editor.id === me.id ? 'You' : editor.name} · {timeAgo(fv.updatedAt)}
          </span>
        )}
      </div>
      {multiline ? <textarea {...common} rows={4} className={cx(common.className, 'resize-y')} /> : <input {...common} type={type} />}
    </div>
  );
}

function Checklist({ readOnly }: { readOnly: boolean }) {
  const client = useClient();
  const { state } = useSnapshot();
  const [text, setText] = useState('');
  const done = state.checklist.filter((i) => i.done).length;
  const total = state.checklist.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    client.dispatch('checklist.add', { itemId: uid(), text: text.trim() });
    setText('');
  };

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="panel-title">
          <ListChecks size={16} /> Shared checklist
        </h3>
        <span className="text-xs text-slate-500">
          {done}/{total} done
        </span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
        <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>

      {total === 0 ? (
        <EmptyState icon={<CheckSquare size={20} />} title="No items yet" hint="Add steps both sides need to complete." />
      ) : (
        <ul className="space-y-1">
          {state.checklist.map((item) => (
            <ChecklistRow key={item.id} itemId={item.id} readOnly={readOnly} />
          ))}
        </ul>
      )}

      {!readOnly && (
        <form onSubmit={add} className="mt-3 flex gap-2">
          <input className="input" placeholder="Add an item…" value={text} onChange={(e) => setText(e.target.value)} aria-label="New checklist item" />
          <button className="btn-secondary shrink-0" disabled={!text.trim()} aria-label="Add item">
            <Plus size={16} />
          </button>
        </form>
      )}
    </section>
  );
}

function ChecklistRow({ itemId, readOnly }: { itemId: string; readOnly: boolean }) {
  const client = useClient();
  const { state, me } = useSnapshot();
  const item = state.checklist.find((i) => i.id === itemId)!;
  const flash = useRecentRemote(item.updatedBy, item.updatedAt);
  const by = state.participants[item.updatedBy];
  const canDelete = !readOnly && (item.createdBy === me.id || me.role === 'host');

  return (
    <li
      key={flash ? `f${item.updatedAt}` : 'n'}
      className={cx(
        'group flex items-center gap-3 rounded-xl px-2 py-1.5 transition',
        flash ? 'remote-flash bg-emerald-50 dark:bg-emerald-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50',
      )}
    >
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 cursor-pointer rounded accent-emerald-600"
        checked={item.done}
        disabled={readOnly}
        onChange={(e) => client.dispatch('checklist.toggle', { itemId, done: e.target.checked })}
        aria-label={item.text}
      />
      <span className={cx('flex-1 text-sm', item.done && 'text-slate-400 line-through')}>{item.text}</span>
      {item.done && by && (
        <span className="hidden text-[10px] text-slate-400 sm:inline">✓ {by.id === me.id ? 'you' : by.name.split(' ')[0]}</span>
      )}
      {canDelete && (
        <button
          className="text-slate-300 opacity-0 transition hover:text-rose-500 focus:opacity-100 group-hover:opacity-100"
          onClick={() => client.dispatch('checklist.remove', { itemId })}
          aria-label={`Delete ${item.text}`}
        >
          <Trash2 size={14} />
        </button>
      )}
    </li>
  );
}
