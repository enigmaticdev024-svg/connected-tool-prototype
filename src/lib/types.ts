/**
 * Domain model for a connected session.
 *
 * Every change in a session is a **durable event**, appended to an ordered log.
 * The UI state is derived by reducing that log (see `reduce` in session.ts).
 * Because state is just "replay the log", syncing a late joiner or a client that
 * reconnects after a network drop is a matter of merging logs.
 *
 * Short-lived signals (presence heartbeats, typing, pings, acks) are
 * **ephemeral signals**. They are broadcast but never stored.
 */

export type Role = 'host' | 'guest';

export interface Participant {
  id: string;
  name: string;
  role: Role;
  color: string;
  /** True for the in-browser simulated guest used in demos. */
  bot?: boolean;
}

export interface Attachment {
  name: string;
  size: number;
  mime: string;
  /** data: URL. Fine for a prototype; a real backend would upload to object storage. */
  url: string;
}

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'changes' | 'withdrawn';

export type SharedField = 'goal' | 'decision' | 'followUp' | 'notes';

/** Durable event payloads, keyed by event type. */
export interface EventPayloads {
  'session.create': { title: string; host: Participant };
  'participant.join': { participant: Participant };
  'participant.leave': { participantId: string };
  'msg.send': { text: string; attachment?: Attachment };
  'msg.read': { upTo: string };
  'checklist.add': { itemId: string; text: string };
  'checklist.toggle': { itemId: string; done: boolean };
  'checklist.remove': { itemId: string };
  'field.update': { field: SharedField; value: string };
  'request.create': { requestId: string; title: string; details: string; amount?: number; due?: string };
  'request.respond': { requestId: string; status: Exclude<RequestStatus, 'pending' | 'withdrawn'>; comment?: string };
  'request.withdraw': { requestId: string };
  'request.comment': { requestId: string; text: string };
  'workspace.lock': { locked: boolean };
  'session.end': Record<string, never>;
}

export type EventType = keyof EventPayloads;

export type SessionEvent<T extends EventType = EventType> = {
  [K in T]: {
    id: string;
    /** Milliseconds since epoch, from the author's clock. Ties are broken by id. */
    ts: number;
    author: string;
    type: K;
    payload: EventPayloads[K];
  };
}[T];

/** Ephemeral signals: broadcast but never persisted. */
export type Signal =
  | { type: 'presence'; participant: Participant; focused: boolean }
  | { type: 'typing'; participantId: string; typing: boolean }
  | { type: 'ping'; from: string; t: number }
  | { type: 'pong'; from: string; to: string; t: number }
  | { type: 'ack'; from: string; upToTs: number }
  | { type: 'sync.request'; from: string }
  | { type: 'sync.response'; from: string; to: string; events: SessionEvent[] }
  | { type: 'leave'; participantId: string };

/** Everything that travels over a transport. */
export type Wire =
  | { kind: 'event'; event: SessionEvent }
  | { kind: 'signal'; signal: Signal };

/* ------------------------------------------------------------------ */
/* Derived state                                                      */
/* ------------------------------------------------------------------ */

export interface Message {
  id: string;
  ts: number;
  author: string;
  text: string;
  attachment?: Attachment;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  createdBy: string;
  updatedBy: string;
  updatedAt: number;
}

export interface FieldValue {
  value: string;
  updatedBy?: string;
  updatedAt?: number;
}

export interface RequestComment {
  id: string;
  ts: number;
  author: string;
  text: string;
}

export interface ApprovalRequest {
  id: string;
  ts: number;
  author: string;
  title: string;
  details: string;
  amount?: number;
  due?: string;
  status: RequestStatus;
  respondedBy?: string;
  respondedAt?: number;
  comments: RequestComment[];
}

export interface SessionState {
  title: string;
  createdAt: number | null;
  participants: Record<string, Participant>;
  /** Participants that have explicitly left. */
  left: Record<string, number>;
  messages: Message[];
  /** participantId → id of the last message they have read. */
  reads: Record<string, string>;
  checklist: ChecklistItem[];
  fields: Record<SharedField, FieldValue>;
  requests: ApprovalRequest[];
  locked: boolean;
  endedAt: number | null;
}
