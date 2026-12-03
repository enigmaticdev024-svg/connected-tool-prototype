import { useEffect, useState } from 'react';
import { useSnapshot } from '../client/ClientContext';
import { timeAgo } from '../lib/format';
import { Avatar } from './ui';

/** Hook: the other participants, with live presence merged in. */
export function useCounterparts() {
  const { state, peers, me } = useSnapshot();
  return Object.values(state.participants)
    .filter((p) => p.id !== me.id)
    .map((p) => {
      const peer = peers[p.id];
      const left = !!state.left[p.id];
      return {
        participant: p,
        online: !!peer?.online && !left,
        typing: !!peer?.typing && !left,
        focused: peer?.focused ?? false,
        lastSeen: peer?.lastSeen ?? state.left[p.id] ?? null,
        left,
      };
    })
    .filter((c) => !(c.left && c.participant.bot));
}

export default function PresenceBar() {
  const { me } = useSnapshot();
  const others = useCounterparts();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const primary = others.find((o) => o.online) ?? others[0];

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex -space-x-2">
        <Avatar participant={me} online ring />
        {others.map((o) => (
          <Avatar key={o.participant.id} participant={o.participant} online={o.online} ring />
        ))}
      </div>
      <div className="hidden min-w-0 leading-tight sm:block">
        {primary ? (
          <>
            <p className="truncate text-xs font-semibold">{primary.participant.name}</p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {primary.typing
                ? 'typing…'
                : primary.online
                  ? primary.focused
                    ? 'Online · viewing'
                    : 'Online · tab in background'
                  : primary.left
                    ? 'Left the session'
                    : primary.lastSeen
                      ? `Last seen ${timeAgo(primary.lastSeen)}`
                      : 'Offline'}
            </p>
          </>
        ) : (
          <p className="text-[11px] text-slate-500">Waiting for the other party…</p>
        )}
      </div>
    </div>
  );
}
