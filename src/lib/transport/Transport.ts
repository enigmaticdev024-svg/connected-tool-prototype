import type { Wire } from '../types';

/**
 * The transport is the only part of the app that knows *how* bytes travel
 * between participants. Everything above it (client, UI) is transport-agnostic.
 *
 * The prototype ships with `BroadcastTransport` (same-browser, cross-tab).
 * To go multi-device, implement this interface on top of e.g.:
 *   - WebSocket / Socket.IO (a Node relay that fans out by session code)
 *   - Firebase Realtime Database / Firestore (onSnapshot to subscribe)
 *   - Supabase Realtime channels (broadcast + presence)
 * No other file needs to change.
 */
export interface Transport {
  /** Join the room for a session code. */
  connect(room: string): void;
  /** Leave the room and release resources. */
  disconnect(): void;
  /** Send to every *other* participant in the room. */
  send(msg: Wire): void;
  /** Receive messages from other participants. Returns an unsubscribe function. */
  subscribe(handler: (msg: Wire) => void): () => void;
}

/** Network conditions applied on top of a transport, for testing and demos. */
export interface NetworkConditions {
  online: boolean;
  /** Artificial one-way delay in ms. */
  latency: number;
}
