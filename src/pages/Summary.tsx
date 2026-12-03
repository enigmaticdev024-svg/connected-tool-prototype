import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckSquare, ClipboardCheck, Clock, Download, MessageSquareText, Printer, Users } from 'lucide-react';
import { Avatar, Logo, RoleChip } from '../components/ui';
import Timeline, { auditEvents, describe } from '../components/Timeline';
import { formatMoney } from '../client/SimulatedPeer';
import { loadIdentity, loadLog, normalizeCode, reduce } from '../lib/session';
import { cx, formatDateTime, formatDuration } from '../lib/format';
import type { RequestStatus, SessionEvent } from '../lib/types';

const STATUS_CLS: Record<RequestStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-rose-100 text-rose-700',
  changes: 'bg-sky-100 text-sky-700',
  withdrawn: 'bg-slate-100 text-slate-500',
};

/** Read-only report built from the event log: the "proof" artifact of a session. */
export default function Summary() {
  const code = normalizeCode(useParams().code ?? '');
  const [events, setEvents] = useState<SessionEvent[]>(() => loadLog(code));
  const me = useMemo(() => loadIdentity(code), [code]);

  // Live-refresh if the session is still running in another tab.
  useEffect(() => {
    const on = (e: StorageEvent) => e.key === `nexus:log:${code}` && setEvents(loadLog(code));
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, [code]);

  const s = useMemo(() => reduce(events), [events]);

  if (!s.createdAt) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-slate-500">No session with code {code} was found in this browser.</p>
        <Link to="/" className="btn-secondary">Back to start</Link>
      </div>
    );
  }

  const end = s.endedAt ?? Date.now();
  const people = Object.values(s.participants);
  const reqCounts = s.requests.reduce<Record<string, number>>((acc, r) => ((acc[r.status] = (acc[r.status] ?? 0) + 1), acc), {});
  const done = s.checklist.filter((i) => i.done).length;

  const download = () => {
    const titles = new Map(s.requests.map((r) => [r.id, r.title]));
    const report = {
      exportedAt: new Date().toISOString(),
      code,
      title: s.title,
      createdAt: new Date(s.createdAt!).toISOString(),
      endedAt: s.endedAt ? new Date(s.endedAt).toISOString() : null,
      participants: people,
      sharedBrief: Object.fromEntries(Object.entries(s.fields).map(([k, v]) => [k, v.value])),
      checklist: s.checklist,
      requests: s.requests,
      messages: s.messages.map(({ attachment, ...m }) => ({ ...m, attachment: attachment ? { name: attachment.name, size: attachment.size } : undefined })),
      auditTrail: auditEvents(events).map((e) => ({
        at: new Date(e.ts).toISOString(),
        type: e.type,
        text: describe(e, s.participants, undefined, (id) => titles.get(id)).text,
      })),
      rawEvents: events,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexus-session-${code}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="min-h-full">
      <header className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-5 py-3">
          {me && !s.endedAt ? (
            <Link to={`/s/${code}`} className="btn-ghost px-2">
              <ArrowLeft size={16} /> Back to session
            </Link>
          ) : (
            <Link to="/" className="btn-ghost px-2">
              <ArrowLeft size={16} /> Home
            </Link>
          )}
          <div className="ml-auto flex gap-2">
            <button className="btn-secondary" onClick={() => window.print()}>
              <Printer size={15} /> Print / PDF
            </button>
            <button className="btn-primary" onClick={download}>
              <Download size={15} /> Export JSON
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Logo className="mb-4 text-sm" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Session summary · {code}</p>
            <h1 className="text-2xl font-bold">{s.title}</h1>
            <p className="text-sm text-slate-500">
              {formatDateTime(s.createdAt)} · {s.endedAt ? `ended ${formatDateTime(s.endedAt)}` : <span className="text-emerald-600">still in progress</span>}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Clock size={16} />} label="Duration" value={formatDuration(end - s.createdAt)} />
          <Stat icon={<Users size={16} />} label="Participants" value={String(people.length)} />
          <Stat icon={<MessageSquareText size={16} />} label="Messages" value={String(s.messages.length)} />
          <Stat
            icon={<ClipboardCheck size={16} />}
            label="Requests approved"
            value={`${reqCounts.approved ?? 0}/${s.requests.length}`}
          />
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Section title="Participants">
            <ul className="space-y-2">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm">
                  <Avatar participant={p} size="sm" />
                  <span className="font-medium">{p.name}</span>
                  <RoleChip role={p.role} />
                  {s.left[p.id] && <span className="text-xs text-slate-400">left</span>}
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Shared brief">
            <dl className="space-y-2 text-sm">
              {(
                [
                  ['Goal', s.fields.goal.value],
                  ['Key decision', s.fields.decision.value],
                  ['Follow-up', s.fields.followUp.value],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                  <dt className="text-slate-500">{k}</dt>
                  <dd>{v || <span className="text-slate-300">n/a</span>}</dd>
                </div>
              ))}
              {s.fields.notes.value && (
                <div className="pt-1">
                  <dt className="text-slate-500">Notes</dt>
                  <dd className="whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">{s.fields.notes.value}</dd>
                </div>
              )}
            </dl>
          </Section>
        </div>

        <Section title={`Checklist · ${done}/${s.checklist.length} complete`}>
          {s.checklist.length === 0 ? (
            <p className="text-sm text-slate-400">No checklist items.</p>
          ) : (
            <ul className="grid gap-1 sm:grid-cols-2">
              {s.checklist.map((i) => (
                <li key={i.id} className="flex items-center gap-2 text-sm">
                  <CheckSquare size={15} className={i.done ? 'text-emerald-500' : 'text-slate-300'} />
                  <span className={cx(i.done && 'text-slate-400 line-through')}>{i.text}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Requests & decisions">
          {s.requests.length === 0 ? (
            <p className="text-sm text-slate-400">No requests were made.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Request</th>
                    <th className="py-2 pr-3 font-medium">From</th>
                    <th className="py-2 pr-3 font-medium">Amount</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {s.requests.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-medium">{r.title}</td>
                      <td className="py-2 pr-3 text-slate-500">{s.participants[r.author]?.name}</td>
                      <td className="py-2 pr-3">{r.amount !== undefined ? formatMoney(r.amount) : '–'}</td>
                      <td className="py-2 pr-3">
                        <span className={cx('chip capitalize', STATUS_CLS[r.status])}>{r.status === 'changes' ? 'changes requested' : r.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Audit trail">
          <div className="-mx-5 -my-4">
            <Timeline events={events} people={s.participants} meId={me?.id} newestFirst={false} />
          </div>
        </Section>
      </main>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        {icon} {label}
      </p>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card break-inside-avoid px-5 py-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
