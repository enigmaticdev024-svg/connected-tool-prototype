import type { EventPayloads, EventType, Participant, SessionEvent, SessionState, SharedField } from './types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I lookalikes

export function newSessionCode(): string {
  let code = '';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return code;
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function uid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const ROLE_COLORS = { host: '#6366f1', guest: '#10b981' } as const;

export function makeEvent<T extends EventType>(type: T, author: string, payload: EventPayloads[T]): SessionEvent<T> {
  return { id: uid(), ts: Date.now(), author, type, payload } as SessionEvent<T>;
}

/** Total order for events: timestamp, then id as a deterministic tie-breaker. */
export function compareEvents(a: SessionEvent, b: SessionEvent): number {
  return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Merge two event logs. Duplicates are dropped by id and the result is sorted.
 * Returns the same array reference if nothing new was added, so callers can skip re-renders.
 */
export function mergeLogs(current: SessionEvent[], incoming: SessionEvent[]): SessionEvent[] {
  if (incoming.length === 0) return current;
  const seen = new Set(current.map((e) => e.id));
  const fresh = incoming.filter((e) => !seen.has(e.id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort(compareEvents);
}

const EMPTY_FIELDS = (): Record<SharedField, { value: string }> => ({
  goal: { value: '' },
  decision: { value: '' },
  followUp: { value: '' },
  notes: { value: '' },
});

export function emptyState(): SessionState {
  return {
    title: 'Untitled session',
    createdAt: null,
    participants: {},
    left: {},
    messages: [],
    reads: {},
    checklist: [],
    fields: EMPTY_FIELDS(),
    requests: [],
    locked: false,
    endedAt: null,
  };
}

/**
 * Pure reducer: replays the event log into UI state.
 * Concurrent edits resolve as last-writer-wins, using the total event order.
 */
export function reduce(events: SessionEvent[]): SessionState {
  const s = emptyState();
  const msgIndex = new Map<string, number>();

  for (const e of events) {
    switch (e.type) {
      case 'session.create':
        s.title = e.payload.title;
        s.createdAt = e.ts;
        s.participants[e.payload.host.id] = e.payload.host;
        break;
      case 'participant.join':
        s.participants[e.payload.participant.id] = e.payload.participant;
        delete s.left[e.payload.participant.id];
        break;
      case 'participant.leave':
        s.left[e.payload.participantId] = e.ts;
        break;
      case 'msg.send':
        msgIndex.set(e.id, s.messages.length);
        s.messages.push({ id: e.id, ts: e.ts, author: e.author, text: e.payload.text, attachment: e.payload.attachment });
        break;
      case 'msg.read': {
        const prev = s.reads[e.author];
        const prevIdx = prev ? msgIndex.get(prev) ?? -1 : -1;
        const nextIdx = msgIndex.get(e.payload.upTo) ?? -1;
        if (nextIdx > prevIdx) s.reads[e.author] = e.payload.upTo;
        break;
      }
      case 'checklist.add':
        if (s.locked && !isHost(s, e.author)) break;
        s.checklist.push({
          id: e.payload.itemId,
          text: e.payload.text,
          done: false,
          createdBy: e.author,
          updatedBy: e.author,
          updatedAt: e.ts,
        });
        break;
      case 'checklist.toggle': {
        if (s.locked && !isHost(s, e.author)) break;
        const item = s.checklist.find((i) => i.id === e.payload.itemId);
        if (item) Object.assign(item, { done: e.payload.done, updatedBy: e.author, updatedAt: e.ts });
        break;
      }
      case 'checklist.remove':
        if (s.locked && !isHost(s, e.author)) break;
        s.checklist = s.checklist.filter((i) => i.id !== e.payload.itemId);
        break;
      case 'field.update':
        if (s.locked && !isHost(s, e.author)) break;
        s.fields[e.payload.field] = { value: e.payload.value, updatedBy: e.author, updatedAt: e.ts };
        break;
      case 'request.create':
        s.requests.push({
          id: e.payload.requestId,
          ts: e.ts,
          author: e.author,
          title: e.payload.title,
          details: e.payload.details,
          amount: e.payload.amount,
          due: e.payload.due,
          status: 'pending',
          comments: [],
        });
        break;
      case 'request.respond': {
        const r = s.requests.find((x) => x.id === e.payload.requestId);
        // Only the counterparty may respond, and only to an open request.
        if (r && r.author !== e.author && (r.status === 'pending' || r.status === 'changes')) {
          r.status = e.payload.status;
          r.respondedBy = e.author;
          r.respondedAt = e.ts;
          if (e.payload.comment) r.comments.push({ id: e.id, ts: e.ts, author: e.author, text: e.payload.comment });
        }
        break;
      }
      case 'request.withdraw': {
        const r = s.requests.find((x) => x.id === e.payload.requestId);
        if (r && r.author === e.author && r.status !== 'approved') r.status = 'withdrawn';
        break;
      }
      case 'request.comment': {
        const r = s.requests.find((x) => x.id === e.payload.requestId);
        if (r) r.comments.push({ id: e.id, ts: e.ts, author: e.author, text: e.payload.text });
        break;
      }
      case 'workspace.lock':
        if (isHost(s, e.author)) s.locked = e.payload.locked;
        break;
      case 'session.end':
        if (isHost(s, e.author)) s.endedAt = e.ts;
        break;
    }
  }
  return s;
}

function isHost(s: SessionState, participantId: string): boolean {
  return s.participants[participantId]?.role === 'host';
}

/* ------------------------------------------------------------------ */
/* Local persistence (stands in for a database)                       */
/* ------------------------------------------------------------------ */

const LOG_KEY = (code: string) => `nexus:log:${code}`;
const ME_KEY = (code: string) => `nexus:me:${code}`;

export function loadLog(code: string): SessionEvent[] {
  try {
    const raw = localStorage.getItem(LOG_KEY(code));
    return raw ? (JSON.parse(raw) as SessionEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveLog(code: string, events: SessionEvent[]): void {
  try {
    // Merge with whatever another tab may have written in the meantime.
    const merged = mergeLogs(loadLog(code), events);
    localStorage.setItem(LOG_KEY(code), JSON.stringify(merged));
  } catch (err) {
    console.warn('[nexus] could not persist session log (storage full?)', err);
  }
}

export function clearLog(code: string): void {
  localStorage.removeItem(LOG_KEY(code));
}

export function sessionExists(code: string): boolean {
  return loadLog(code).some((e) => e.type === 'session.create');
}

/** The identity is per tab (sessionStorage), so two tabs can act as two people. */
export function loadIdentity(code: string) {
  try {
    const raw = sessionStorage.getItem(ME_KEY(code));
    return raw ? (JSON.parse(raw) as Participant) : null;
  } catch {
    return null;
  }
}

export function saveIdentity(code: string, me: Participant): void {
  sessionStorage.setItem(ME_KEY(code), JSON.stringify(me));
}

/** Create a new session locally and return its code. The creator becomes the host. */
export function createSession(title: string, hostName: string, code = newSessionCode()): { code: string; host: Participant } {
  const host: Participant = { id: uid(), name: hostName.trim() || 'Host', role: 'host', color: ROLE_COLORS.host };
  const created = makeEvent('session.create', host.id, { title: title.trim() || 'Untitled session', host });
  saveLog(code, [created]);
  saveIdentity(code, host);
  return { code, host };
}

export function makeGuest(name: string): Participant {
  return { id: uid(), name: name.trim() || 'Guest', role: 'guest', color: ROLE_COLORS.guest };
}

export function sessionTitle(code: string): string | null {
  const created = loadLog(code).find((e) => e.type === 'session.create');
  return created && created.type === 'session.create' ? created.payload.title : null;
}

/** Recent sessions shown on the landing page. */
export function listRecentSessions(): { code: string; title: string; createdAt: number; ended: boolean }[] {
  const out: { code: string; title: string; createdAt: number; ended: boolean }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith('nexus:log:')) continue;
    const code = key.slice('nexus:log:'.length);
    const log = loadLog(code);
    const created = log.find((e) => e.type === 'session.create');
    if (!created || created.type !== 'session.create') continue;
    out.push({
      code,
      title: created.payload.title,
      createdAt: created.ts,
      ended: log.some((e) => e.type === 'session.end'),
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter((p) => /^[\p{L}\p{N}]/u.test(p))
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}
