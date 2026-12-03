import { BroadcastTransport } from '../lib/transport/BroadcastTransport';
import type { NetworkConditions } from '../lib/transport/Transport';
import { compareEvents, loadLog, makeEvent, mergeLogs, reduce, saveLog } from '../lib/session';
import type { EventPayloads, EventType, Participant, SessionEvent, SessionState, Signal, Wire } from '../lib/types';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface PeerInfo {
  participant: Participant;
  lastSeen: number;
  online: boolean;
  focused: boolean;
  typing: boolean;
  /** Highest event timestamp this peer has acknowledged receiving. */
  ackTs: number;
}

export interface ClientSnapshot {
  code: string;
  me: Participant;
  events: SessionEvent[];
  state: SessionState;
  status: ConnectionStatus;
  latency: number | null;
  peers: Record<string, PeerInfo>;
  /** Ids of my events written while offline and not yet sent. */
  queued: ReadonlySet<string>;
  network: NetworkConditions;
}

export interface Notification {
  id: string;
  event: SessionEvent;
}

const HEARTBEAT_MS = 2000;
const PING_MS = 3000;
const PEER_TIMEOUT_MS = 6500;
const TYPING_TIMEOUT_MS = 4000;

/**
 * One participant's live connection to a session.
 *
 * It owns the local copy of the event log, applies local actions with zero
 * latency (optimistic), sends them over the transport, merges what peers send
 * back and keeps short-lived presence data.
 *
 * Exposes `subscribe` / `getSnapshot` for React's useSyncExternalStore, so
 * several clients can live in one page (used by the split-screen demo).
 */
export class SessionClient {
  readonly code: string;
  readonly me: Participant;
  private transport = new BroadcastTransport();
  private events: SessionEvent[] = [];
  private state: SessionState;
  private peers: Record<string, PeerInfo> = {};
  private queue: SessionEvent[] = [];
  private status: ConnectionStatus = 'connecting';
  private latency: number | null = null;
  private snapshot: ClientSnapshot;
  private listeners = new Set<() => void>();
  private notifyListeners = new Set<(n: Notification) => void>();
  private timers: ReturnType<typeof setInterval>[] = [];
  private typingTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private unsub: (() => void) | null = null;
  private started = false;
  private startedAt = 0;

  constructor(code: string, me: Participant) {
    this.code = code;
    this.me = me;
    this.events = loadLog(code);
    this.state = reduce(this.events);
    this.snapshot = this.buildSnapshot();
  }

  /* ---------------- lifecycle ---------------- */

  start(): void {
    if (this.started) return;
    this.started = true;
    this.startedAt = Date.now();
    this.transport.connect(this.code);
    this.unsub = this.transport.subscribe((msg) => this.onWire(msg));

    // Ask peers for anything we're missing, then announce ourselves.
    this.signal({ type: 'sync.request', from: this.me.id });
    if (!this.state.participants[this.me.id] || this.state.left[this.me.id]) {
      this.dispatch('participant.join', { participant: this.me });
    }
    this.heartbeat();

    this.timers.push(setInterval(() => this.heartbeat(), HEARTBEAT_MS));
    this.timers.push(setInterval(() => this.ping(), PING_MS));
    this.timers.push(setInterval(() => this.sweepPeers(), 1000));
    document.addEventListener('visibilitychange', this.onVisibility);

    // Show a brief "connecting" state; a real transport would wait for the socket handshake.
    setTimeout(() => {
      if (this.status === 'connecting') this.setStatus('live');
    }, 450);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.signal({ type: 'leave', participantId: this.me.id });
    this.flushSave();
    this.timers.forEach(clearInterval);
    this.timers = [];
    Object.values(this.typingTimers).forEach(clearTimeout);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.unsub?.();
    this.transport.disconnect();
  }

  /* ---------------- store API (useSyncExternalStore) ---------------- */

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ClientSnapshot => this.snapshot;

  /** Fired for each durable event authored by someone else that arrives live. */
  onNotify(listener: (n: Notification) => void): () => void {
    this.notifyListeners.add(listener);
    return () => this.notifyListeners.delete(listener);
  }

  /* ---------------- actions ---------------- */

  dispatch<T extends EventType>(type: T, payload: EventPayloads[T]): SessionEvent<T> {
    const typed = makeEvent(type, this.me.id, payload);
    const event = typed as unknown as SessionEvent;
    this.applyEvents([event]);
    if (this.transport.getConditions().online) {
      this.transport.send({ kind: 'event', event });
    } else {
      this.queue.push(event); // flushed on reconnect
    }
    this.emit();
    return typed;
  }

  setTyping(typing: boolean): void {
    this.signal({ type: 'typing', participantId: this.me.id, typing });
  }

  /** Mark the latest message from someone else as read (a no-op if it already is). */
  markRead(): void {
    const msgs = this.state.messages;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].author !== this.me.id) {
        if (this.state.reads[this.me.id] !== msgs[i].id) this.dispatch('msg.read', { upTo: msgs[i].id });
        return;
      }
    }
  }

  setNetwork(next: Partial<NetworkConditions>): void {
    const wasOnline = this.transport.getConditions().online;
    this.transport.setConditions(next);
    const online = this.transport.getConditions().online;

    if (wasOnline && !online) {
      this.setStatus('offline');
      this.latency = null;
    } else if (!wasOnline && online) {
      this.setStatus('reconnecting');
      // Flush everything written while offline, then resync.
      const pending = this.queue;
      this.queue = [];
      pending.forEach((event) => this.transport.send({ kind: 'event', event }));
      this.signal({ type: 'sync.request', from: this.me.id });
      this.heartbeat();
      this.reconnectTimer = setTimeout(() => this.setStatus('live'), 900 + this.transport.getConditions().latency * 2);
    }
    this.emit();
  }

  /* ---------------- internals ---------------- */

  private onWire(msg: Wire): void {
    if (msg.kind === 'event') {
      this.receiveEvents([msg.event], true);
      return;
    }
    const s = msg.signal;
    switch (s.type) {
      case 'presence':
        if (s.participant.id === this.me.id) return;
        this.touchPeer(s.participant, { focused: s.focused });
        break;
      case 'typing': {
        const peer = this.peers[s.participantId];
        if (!peer) return;
        this.peers = { ...this.peers, [s.participantId]: { ...peer, typing: s.typing, lastSeen: Date.now(), online: true } };
        clearTimeout(this.typingTimers[s.participantId]);
        if (s.typing) {
          this.typingTimers[s.participantId] = setTimeout(() => {
            const p = this.peers[s.participantId];
            if (p?.typing) {
              this.peers = { ...this.peers, [s.participantId]: { ...p, typing: false } };
              this.emit();
            }
          }, TYPING_TIMEOUT_MS);
        }
        this.emit();
        break;
      }
      case 'ping':
        if (s.from !== this.me.id) this.signal({ type: 'pong', from: this.me.id, to: s.from, t: s.t });
        break;
      case 'pong':
        if (s.to === this.me.id) {
          this.latency = Date.now() - s.t;
          if (this.status !== 'offline') this.setStatus('live');
          this.emit();
        }
        break;
      case 'ack': {
        const peer = this.peers[s.from];
        if (peer && s.upToTs > peer.ackTs) {
          this.peers = { ...this.peers, [s.from]: { ...peer, ackTs: s.upToTs } };
          this.emit();
        }
        break;
      }
      case 'sync.request':
        if (s.from !== this.me.id) {
          this.signal({ type: 'sync.response', from: this.me.id, to: s.from, events: this.events });
          this.heartbeat();
        }
        break;
      case 'sync.response':
        if (s.to === this.me.id) {
          this.receiveEvents(s.events, true);
          if (this.status === 'reconnecting') this.setStatus('live');
        }
        break;
      case 'leave': {
        const peer = this.peers[s.participantId];
        if (peer) {
          this.peers = { ...this.peers, [s.participantId]: { ...peer, online: false, typing: false } };
          this.emit();
        }
        break;
      }
    }
  }

  private receiveEvents(incoming: SessionEvent[], live: boolean): void {
    const before = this.events;
    const fresh = this.applyEvents(incoming);
    if (fresh.length === 0) return;
    // A message from the author proves that author is online.
    for (const e of fresh) {
      const author = this.state.participants[e.author];
      if (author && author.id !== this.me.id && e.ts > Date.now() - PEER_TIMEOUT_MS) this.touchPeer(author, {});
      if (author?.id !== this.me.id && this.peers[e.author]?.typing && e.type === 'msg.send') {
        this.peers = { ...this.peers, [e.author]: { ...this.peers[e.author], typing: false } };
      }
    }
    this.signal({ type: 'ack', from: this.me.id, upToTs: this.events[this.events.length - 1]?.ts ?? 0 });
    this.emit();
    if (live && before !== this.events) {
      for (const e of fresh) {
        if (e.author !== this.me.id && e.ts >= this.startedAt - 1000) {
          this.notifyListeners.forEach((l) => l({ id: e.id, event: e }));
        }
      }
    }
  }

  /** Merge events into the log. Returns the ones that were new. */
  private applyEvents(incoming: SessionEvent[]): SessionEvent[] {
    const known = new Set(this.events.map((e) => e.id));
    const fresh = incoming.filter((e) => !known.has(e.id)).sort(compareEvents);
    if (fresh.length === 0) return [];
    this.events = mergeLogs(this.events, fresh);
    this.state = reduce(this.events);
    this.scheduleSave();
    return fresh;
  }

  private touchPeer(participant: Participant, patch: Partial<PeerInfo>): void {
    const prev = this.peers[participant.id];
    this.peers = {
      ...this.peers,
      [participant.id]: {
        focused: prev?.focused ?? true,
        typing: prev?.typing ?? false,
        ackTs: prev?.ackTs ?? 0,
        ...patch,
        participant,
        lastSeen: Date.now(),
        online: true,
      },
    };
    this.emit();
  }

  private sweepPeers(): void {
    const now = Date.now();
    let changed = false;
    const next = { ...this.peers };
    for (const [id, p] of Object.entries(next)) {
      const online = now - p.lastSeen < PEER_TIMEOUT_MS;
      if (online !== p.online) {
        next[id] = { ...p, online, typing: online ? p.typing : false };
        changed = true;
      }
    }
    if (changed) {
      this.peers = next;
      this.emit();
    }
  }

  private heartbeat(): void {
    this.signal({
      type: 'presence',
      participant: this.me,
      focused: typeof document === 'undefined' ? true : document.visibilityState === 'visible',
    });
  }

  private ping(): void {
    const anyPeer = Object.values(this.peers).some((p) => p.online);
    if (anyPeer) this.signal({ type: 'ping', from: this.me.id, t: Date.now() });
    else if (this.latency !== null) {
      this.latency = null;
      this.emit();
    }
  }

  private onVisibility = () => this.heartbeat();

  private signal(signal: Signal): void {
    this.transport.send({ kind: 'signal', signal });
  }

  private setStatus(status: ConnectionStatus): void {
    if (this.status === status) return;
    if (status === 'live' && !this.transport.getConditions().online) return;
    this.status = status;
    this.emit();
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.flushSave(), 150);
  }

  private flushSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    saveLog(this.code, this.events);
  }

  private buildSnapshot(): ClientSnapshot {
    return {
      code: this.code,
      me: this.me,
      events: this.events,
      state: this.state,
      status: this.status,
      latency: this.latency,
      peers: this.peers,
      queued: new Set(this.queue.map((e) => e.id)),
      network: this.transport.getConditions(),
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }
}
