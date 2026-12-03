import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Columns2,
  History,
  MessageSquareText,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { Logo } from '../components/ui';
import { createSession, isValidCode, listRecentSessions, normalizeCode } from '../lib/session';
import { cx, timeAgo } from '../lib/format';
import { useTheme } from '../lib/theme';

const FEATURES = [
  { icon: Radio, title: 'Real-time sync', text: 'Every action reaches the other side instantly, with presence and typing indicators.' },
  { icon: CheckCircle2, title: 'Request → Approve', text: 'Send structured requests that the third party approves, rejects or sends back.' },
  { icon: MessageSquareText, title: 'Chat & files', text: 'Live messaging with delivered and read receipts and file sharing.' },
  { icon: ShieldCheck, title: 'Audit trail', text: 'Every event is logged, replayable and exportable as a session summary.' },
];

export default function Landing() {
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState(() => localStorage.getItem('nexus:name') ?? '');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const recent = useMemo(() => listRecentSessions(), []);

  const rememberName = () => name.trim() && localStorage.setItem('nexus:name', name.trim());

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    rememberName();
    const { code } = createSession(title || 'Project kickoff', name || 'Host');
    navigate(`/s/${code}`);
  };

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    rememberName();
    navigate(`/join/${code}`, { state: { name } });
  };

  return (
    <div className="relative min-h-full overflow-hidden">
      {/* Background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-brand-400/20 blur-3xl dark:bg-brand-600/20" />
        <div className="absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-600/10" />
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo className="text-lg" />
        <div className="flex items-center gap-1">
          <Link to="/demo" className="btn-ghost hidden sm:inline-flex">
            <Columns2 size={16} /> Split-screen demo
          </Link>
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-4 lg:grid-cols-[1.1fr_1fr] lg:pt-12">
        <section className="flex flex-col justify-center">
          <span className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-brand-200 bg-white/70 px-3 py-1 text-xs font-medium text-brand-700 backdrop-blur dark:border-brand-500/30 dark:bg-slate-900/60 dark:text-brand-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live prototype · no install, no account
          </span>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Connect with a third party.
            <br />
            <span className="bg-gradient-to-r from-brand-600 to-emerald-500 bg-clip-text text-transparent">
              Work together in real time.
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-base text-slate-600 dark:text-slate-400">
            Start a session, share a code or QR, and collaborate live: chat, a shared workspace and formal
            approvals, all synced instantly between both sides.
          </p>

          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  <Icon size={18} />
                </span>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <div className="card p-2">
            <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/60">
              {(['create', 'join'] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={cx(
                    'rounded-lg py-2 text-sm font-medium transition',
                    tab === t
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300',
                  )}
                >
                  {t === 'create' ? 'Start a session' : 'Join with a code'}
                </button>
              ))}
            </div>

            {tab === 'create' ? (
              <form onSubmit={onCreate} className="space-y-4 p-4">
                <div>
                  <label className="label" htmlFor="name">Your name</label>
                  <input id="name" className="input" placeholder="e.g. Jordan Lee" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                </div>
                <div>
                  <label className="label" htmlFor="title">Session title</label>
                  <input id="title" className="input" placeholder="Project kickoff" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <button className="btn-primary w-full py-2.5">
                  Create session <ArrowRight size={16} />
                </button>
                <p className="text-center text-xs text-slate-400">You'll get an invite code, link and QR for the other party.</p>
              </form>
            ) : (
              <form onSubmit={onJoin} className="space-y-4 p-4">
                <div>
                  <label className="label" htmlFor="code">Session code</label>
                  <input
                    id="code"
                    className="input text-center font-mono text-xl uppercase tracking-[0.5em]"
                    placeholder="ABC123"
                    value={code}
                    onChange={(e) => setCode(normalizeCode(e.target.value))}
                    autoFocus
                    inputMode="text"
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="jname">Your name</label>
                  <input id="jname" className="input" placeholder="e.g. Alex Kim" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <button className="btn-success w-full py-2.5" disabled={!isValidCode(code)}>
                  Join session <ArrowRight size={16} />
                </button>
              </form>
            )}
          </div>

          <Link
            to="/demo"
            className="card group flex items-center gap-4 p-4 transition hover:border-brand-300 dark:hover:border-brand-500/50"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-emerald-500 text-white">
              <Columns2 size={20} />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold">Split-screen demo</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">See both sides of a session side by side, in one window.</p>
            </div>
            <ArrowRight size={18} className="text-slate-400 transition group-hover:translate-x-0.5" />
          </Link>

          {recent.length > 0 && (
            <div className="card p-4">
              <p className="panel-title mb-2">
                <History size={15} /> Recent sessions on this device
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recent.map((r) => (
                  <li key={r.code}>
                    <Link
                      to={r.ended ? `/s/${r.code}/summary` : `/join/${r.code}`}
                      className="flex items-center justify-between gap-3 py-2 text-sm hover:text-brand-600"
                    >
                      <span className="truncate">{r.title}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono">{r.code}</span>
                        {r.ended ? (
                          <span className="chip bg-slate-100 text-slate-500 dark:bg-slate-800">Ended</span>
                        ) : (
                          <span className="chip bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Open</span>
                        )}
                        {timeAgo(r.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Users size={13} /> Tip: open the invite link in a second browser tab to act as the third party.
          </p>
        </section>
      </main>
    </div>
  );
}
