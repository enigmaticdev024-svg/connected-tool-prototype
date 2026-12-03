import type { Wire } from '../types';
import type { NetworkConditions, Transport } from './Transport';

/**
 * Real-time transport built on the browser's BroadcastChannel API.
 *
 * Every tab, and every instance inside a tab, that opens a channel with the
 * same name receives the others' messages instantly. This needs no server, so
 * it is ideal for a frontend-only prototype. It does not cross devices; swap
 * in a WebSocket or Firebase transport for that (see Transport.ts).
 *
 * It also simulates network conditions (offline, latency), so the demo can
 * show the reconnect and offline-queue behaviour.
 */
export class BroadcastTransport implements Transport {
  private channel: BroadcastChannel | null = null;
  private handlers = new Set<(msg: Wire) => void>();
  private conditions: NetworkConditions = { online: true, latency: 0 };

  connect(room: string): void {
    this.disconnect();
    this.channel = new BroadcastChannel(`nexus:${room}`);
    this.channel.onmessage = (ev: MessageEvent<Wire>) => {
      // While "offline", inbound traffic is lost, just like a dropped socket.
      if (!this.conditions.online) return;
      this.handlers.forEach((h) => h(ev.data));
    };
  }

  disconnect(): void {
    this.channel?.close();
    this.channel = null;
  }

  send(msg: Wire): void {
    if (!this.channel || !this.conditions.online) return;
    const ch = this.channel;
    // Latency is applied on the sending side only, so a round trip costs 2× latency.
    this.deliverLater(() => {
      try {
        ch.postMessage(msg);
      } catch {
        /* channel closed mid-flight */
      }
    });
  }

  subscribe(handler: (msg: Wire) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  setConditions(next: Partial<NetworkConditions>): void {
    this.conditions = { ...this.conditions, ...next };
  }

  getConditions(): NetworkConditions {
    return this.conditions;
  }

  private deliverLater(fn: () => void): void {
    const delay = this.conditions.latency;
    if (delay <= 0) fn();
    else setTimeout(fn, delay);
  }
}
