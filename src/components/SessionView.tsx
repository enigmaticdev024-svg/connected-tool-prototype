import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  CloudOff,
  FileBarChart2,
  Flag,
  History,
  LayoutGrid,
  Lightbulb,
  LogOut,
  MessageSquareText,
  Moon,
  MoreHorizontal,
  Sun,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useClient, useSnapshot } from '../client/ClientContext';
import { simulatedGuest } from '../client/SimulatedPeer';
import { cx } from '../lib/format';
import { useMediaQuery, useTheme } from '../lib/theme';
import Chat from './Chat';
import ConnectionBadge from './ConnectionBadge';
import DemoControls from './DemoControls';
import { InviteCard, Lobby } from './Invite';
import PresenceBar, { useCounterparts } from './PresenceBar';
import Requests, { useAwaitingMe } from './Requests';
import Timeline from './Timeline';
import Toasts from './Toasts';
import Workspace from './Workspace';
import { Overlay, RoleChip } from './ui';

type Tab = 'chat' | 'workspace' | 'requests' | 'activity';

export function useUnreadCount(): number {
  const { state, me } = useSnapshot();
  const lastRead = state.reads[me.id];
  const idx = lastRead ? state.messages.findIndex((m) => m.id === lastRead) : -1;
  return state.messages.slice(idx + 1).filter((m) => m.author !== me.id).length;
}

export default function SessionView({
  compact = false,
  label,
  sound: soundDefault = true,
  allowBot = true,
}: {
  /** Force the tabbed (mobile) layout, used by the split-screen demo. */
  compact?: boolean;
  label?: ReactNode;
  sound?: boolean;
  allowBot?: boolean;
}) {
  const client = useClient();
  const snap = useSnapshot();
  const { state, me, code, events, network } = snap;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const wideQuery = useMediaQuery('(min-width: 1100px)');
  const wide = wideQuery && !compact;

  const [tab, setTab] = useState<Tab>('chat');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sound, setSound] = useState(() => soundDefault && localStorage.getItem('nexus:sound') !== '0');
  const [lobbyDismissed, setLobbyDismissed] = useState(() => sessionStorage.getItem(`nexus:lobby:${code}`) === '1');
  const [tipDismissed, setTipDismissed] = useState(() => compact || localStorage.getItem('nexus:tip') === '1');

  const others = useCounterparts();
  const unread = useUnreadCount();
  const awaiting = useAwaitingMe();
  const isHost = me.role === 'host';
  const ended = !!state.endedAt;
  const hasGuest = Object.values(state.participants).some((p) => p.role === 'guest');
  const showLobby = isHost && !hasGuest && !lobbyDismissed && !ended;
  const chatVisible = wide || tab === 'chat';
  const endedBy = Object.values(state.participants).find((p) => p.role === 'host');

  const dismissLobby = () => {
    sessionStorage.setItem(`nexus:lobby:${code}`, '1');
    setLobbyDismissed(true);
  };

  const toggleSound = () => {
    localStorage.setItem('nexus:sound', sound ? '0' : '1');
    setSound(!sound);
  };

  const endSession = () => {
    client.dispatch('session.end', {});
    simulatedGuest.stop(code);
    setConfirmEnd(false);
  };

  const leave = () => {
    client.dispatch('participant.leave', { participantId: me.id });
    navigate('/');
  };

  // Close the overflow menu on outside click.
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const tabs: { id: Tab; label: string; icon: ReactNode; badge?: number; hideWide?: boolean }[] = [
    { id: 'chat', label: 'Chat', icon: <MessageSquareText size={18} />, badge: tab === 'chat' ? 0 : unread },
    { id: 'workspace', label: 'Workspace', icon: <LayoutGrid size={18} /> },
    { id: 'requests', label: 'Requests', icon: <ClipboardCheck size={18} />, badge: awaiting },
    { id: 'activity', label: 'Activity', icon: <History size={18} /> },
  ];

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* ---------- Header ---------- */}
      <header className="no-print z-20 flex items-center gap-3 border-b border-slate-200 bg-white/80 px-3 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 sm:px-4">
        {!compact && (
          <Link to="/" className="shrink-0" aria-label="Home">
            <img src="/icon.svg" alt="" className="h-8 w-8" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold">{state.title}</h1>
            <RoleChip role={me.role} />
            {label}
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <button
              onClick={() => setInviteOpen(true)}
              className="font-mono text-[11px] tracking-widest text-slate-500 hover:text-brand-600"
              title="Show invite details"
            >
              {code}
            </button>
            <ConnectionBadge />
          </div>
        </div>

        <PresenceBar />

        <div className="flex shrink-0 items-center gap-0.5">
          {isHost && !ended && (
            <button className={cx('btn-secondary px-2.5 py-1.5 text-xs', compact && 'hidden')} onClick={() => setInviteOpen(true)}>
              <UserPlus size={14} /> <span className="hidden sm:inline">Invite</span>
            </button>
          )}
          {!wide && !showLobby && <DemoControls allowBot={allowBot} inHeader />}
          {wide && (
            <button className="icon-btn" onClick={() => setActivityOpen(true)} aria-label="Activity log" title="Activity log">
              <History size={18} />
            </button>
          )}
          <div className="relative" ref={menuRef}>
            <button className="icon-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="More options" aria-expanded={menuOpen}>
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="card absolute right-0 top-11 z-50 w-56 animate-fade-in p-1.5 shadow-xl" role="menu">
                <MenuItem icon={<FileBarChart2 size={15} />} onClick={() => window.open(`/s/${code}/summary`, compact ? '_blank' : '_self')}>
                  Session summary
                </MenuItem>
                {isHost && !ended && (
                  <MenuItem icon={<UserPlus size={15} />} onClick={() => { setInviteOpen(true); setMenuOpen(false); }}>
                    Invite details
                  </MenuItem>
                )}
                <MenuItem icon={sound ? <VolumeX size={15} /> : <Volume2 size={15} />} onClick={toggleSound}>
                  {sound ? 'Mute notifications' : 'Unmute notifications'}
                </MenuItem>
                {!compact && (
                  <MenuItem icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} onClick={toggleTheme}>
                    {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  </MenuItem>
                )}
                <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
                {isHost && !ended && (
                  <MenuItem danger icon={<Flag size={15} />} onClick={() => { setConfirmEnd(true); setMenuOpen(false); }}>
                    End session for everyone
                  </MenuItem>
                )}
                {!isHost && !compact && (
                  <MenuItem danger icon={<LogOut size={15} />} onClick={leave}>
                    Leave session
                  </MenuItem>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ---------- Banners ---------- */}
      {!network.online && (
        <div className="no-print flex items-center gap-2 bg-rose-600 px-4 py-1.5 text-xs font-medium text-white" role="alert">
          <CloudOff size={14} /> You're offline. Your changes are saved locally and will sync when you reconnect.
        </div>
      )}
      {ended && (
        <div className="flex flex-wrap items-center gap-2 bg-slate-900 px-4 py-2 text-xs text-white dark:bg-slate-800">
          <Flag size={14} /> This session was ended by {endedBy?.id === me.id ? 'you' : endedBy?.name ?? 'the host'}. It is now read-only.
          <Link to={`/s/${code}/summary`} target={compact ? '_blank' : undefined} className="ml-auto rounded-lg bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25">
            View summary →
          </Link>
        </div>
      )}
      {!tipDismissed && !showLobby && !ended && (
        <div className="no-print flex items-start gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs text-brand-800 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200">
          <Lightbulb size={14} className="mt-0.5 shrink-0" />
          <p className="flex-1">
            <b>Tip:</b> everything here syncs live. Try <b>Test controls</b> {wide ? '(bottom-left)' : '(flask icon, top-right)'} to add a simulated guest, seed sample
            data or simulate a dropped connection. You can also open the invite link in a second tab.
          </p>
          <button onClick={() => { localStorage.setItem('nexus:tip', '1'); setTipDismissed(true); }} aria-label="Dismiss tip">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ---------- Body ---------- */}
      <main className="min-h-0 flex-1">
        {showLobby ? (
          <Lobby onSkip={dismissLobby} />
        ) : wide ? (
          <div className="grid h-full grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_380px] gap-3 p-3">
            <Panel title="Shared workspace" icon={<LayoutGrid size={15} />}>
              <Workspace />
            </Panel>
            <Panel title="Requests" icon={<ClipboardCheck size={15} />} badge={awaiting} badgeLabel="awaiting you">
              <Requests />
            </Panel>
            <Panel
              title="Chat"
              icon={<MessageSquareText size={15} />}
              extra={others.some((o) => o.online) ? <span className="text-[11px] font-normal text-emerald-600">● connected</span> : null}
            >
              <Chat visible />
            </Panel>
          </div>
        ) : (
          <div className="h-full">
            {tab === 'chat' && <Chat visible />}
            {tab === 'workspace' && <Workspace />}
            {tab === 'requests' && <Requests />}
            {tab === 'activity' && (
              <div className="scroll-thin h-full overflow-y-auto">
                <Timeline events={events} people={state.participants} meId={me.id} />
              </div>
            )}
          </div>
        )}
      </main>

      {/* ---------- Mobile / compact tab bar ---------- */}
      {!wide && !showLobby && (
        <nav className="no-print grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                'relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition',
                tab === t.id ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500',
              )}
            >
              {t.icon}
              {t.label}
              {!!t.badge && (
                <span className="absolute right-[calc(50%-20px)] top-1 min-w-[18px] rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[18px] text-white">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}

      {/* ---------- Floating layers ---------- */}
      <Toasts chatVisible={chatVisible} sound={sound} />
      {wide && !showLobby && <DemoControls allowBot={allowBot} />}

      <Overlay open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite the other party">
        <InviteCard onDone={() => setInviteOpen(false)} />
      </Overlay>
      <Overlay open={activityOpen} onClose={() => setActivityOpen(false)} title="Activity log" side="right">
        <Timeline events={events} people={state.participants} meId={me.id} />
      </Overlay>
      <Overlay open={confirmEnd} onClose={() => setConfirmEnd(false)} title="End session?">
        <div className="space-y-4 p-5">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This ends the session for everyone. Chat, workspace and requests become read-only, and a summary is available
            to both sides.
          </p>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setConfirmEnd(false)}>Cancel</button>
            <button className="btn-danger" onClick={endSession}>
              <Flag size={15} /> End session
            </button>
          </div>
        </div>
      </Overlay>
    </div>
  );
}

function Panel({
  title,
  icon,
  badge,
  badgeLabel,
  extra,
  children,
}: {
  title: string;
  icon: ReactNode;
  badge?: number;
  badgeLabel?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card flex min-h-0 flex-col overflow-hidden" aria-label={title}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <h2 className="panel-title">
          {icon} {title}
        </h2>
        {!!badge && (
          <span className="chip bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {badge} {badgeLabel}
          </span>
        )}
        <span className="ml-auto">{extra}</span>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition',
        danger ? 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10' : 'hover:bg-slate-100 dark:hover:bg-slate-800',
      )}
    >
      {icon}
      {children}
    </button>
  );
}
