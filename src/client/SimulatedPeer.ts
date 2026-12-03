import { ROLE_COLORS, uid } from '../lib/session';
import type { Participant, SessionEvent } from '../lib/types';
import { SessionClient } from './SessionClient';

/**
 * A scripted third party for single-screen demos.
 *
 * It is a real `SessionClient` on its own transport connection. It joins,
 * sends presence and acks, and exchanges events exactly like a human in another
 * tab. A small behaviour script then reacts to what the host does.
 */
export class SimulatedPeer {
  readonly client: SessionClient;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private off: (() => void) | null = null;
  private replyIdx = 0;
  private openedRequest = false;
  private stopped = false;

  constructor(code: string) {
    const me: Participant = {
      id: `bot-${code}`,
      name: 'Alex (simulated)',
      role: 'guest',
      color: ROLE_COLORS.guest,
      bot: true,
    };
    this.client = new SessionClient(code, me);
  }

  start(): void {
    this.client.start();
    this.off = this.client.onNotify(({ event }) => this.react(event));
    const host = this.hostName();
    this.later(1200, () => this.say(`Hi ${host}! I've joined the session. Ready when you are.`, 900));
    this.later(9000, () => this.openRequest());
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.off?.();
    if (!this.client.getSnapshot().state.endedAt) {
      this.client.dispatch('participant.leave', { participantId: this.client.me.id });
    }
    this.client.stop();
  }

  private react(e: SessionEvent): void {
    const s = this.client.getSnapshot().state;
    if (s.endedAt) {
      simulatedGuest.stop(this.client.code);
      return;
    }

    switch (e.type) {
      case 'msg.send': {
        this.later(500, () => this.client.markRead());
        this.say(this.replyTo(e.payload.text, !!e.payload.attachment), 1400 + Math.random() * 1200, 900);
        break;
      }
      case 'request.create': {
        const { requestId, title, amount } = e.payload;
        this.later(700, () => this.say(`Got your request “${title}”. Reviewing now…`, 700));
        this.later(3800, () => {
          if (amount !== undefined && amount > 5000) {
            this.client.dispatch('request.respond', {
              requestId,
              status: 'changes',
              comment: `${formatMoney(amount)} is above what I can sign off on. Could we bring it under 5,000?`,
            });
          } else {
            this.client.dispatch('request.respond', {
              requestId,
              status: 'approved',
              comment: 'Looks good to me. Approved.',
            });
          }
        });
        break;
      }
      case 'request.respond': {
        const req = s.requests.find((r) => r.id === e.payload.requestId);
        if (req?.author === this.client.me.id) {
          const verdict = e.payload.status === 'approved' ? 'Thanks for approving!' : 'Understood, I’ll revise it.';
          this.say(verdict, 1200);
        }
        break;
      }
      case 'request.comment': {
        const req = s.requests.find((r) => r.id === e.payload.requestId);
        if (req) {
          this.later(1800, () =>
            this.client.dispatch('request.comment', { requestId: req.id, text: 'Noted, thanks for the context.' }),
          );
        }
        break;
      }
      case 'checklist.add': {
        // Tick off roughly half of the new items, to show a two-way edit.
        if (Math.random() < 0.55) {
          const { itemId } = e.payload;
          this.later(3500 + Math.random() * 2500, () => {
            const item = this.client.getSnapshot().state.checklist.find((i) => i.id === itemId);
            if (item && !item.done && !this.client.getSnapshot().state.locked) {
              this.client.dispatch('checklist.toggle', { itemId, done: true });
            }
          });
        }
        break;
      }
      case 'field.update': {
        if (e.payload.field === 'goal' && e.payload.value.length > 12) {
          this.debounce('goal', 4000, () => this.say('The goal reads well. I’m aligned with it.', 900));
        }
        break;
      }
      case 'workspace.lock':
        this.say(e.payload.locked ? 'I see the workspace is locked now. I’ll stick to chat.' : 'Workspace unlocked, thanks!', 900);
        break;
    }
  }

  private openRequest(): void {
    if (this.openedRequest) return;
    this.openedRequest = true;
    const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    this.client.dispatch('request.create', {
      requestId: uid(),
      title: 'Confirm kickoff date',
      details: 'Could you confirm the kickoff date so I can book the team? I’ve proposed the date below.',
      due,
    });
    this.say('I just sent you a request to confirm the kickoff date.', 600);
  }

  private replyTo(text: string, hasFile: boolean): string {
    const t = text.toLowerCase();
    if (hasFile) return 'Thanks for the file. I’ll take a look.';
    if (/\b(hi|hello|hey)\b/.test(t)) return `Hey ${this.hostName()}! Good to be connected.`;
    if (/price|cost|budget|quote|\$/.test(t)) return 'On budget: happy to discuss. Could you send it as a request so I can approve it formally?';
    if (/when|date|time|schedule|tomorrow|today/.test(t)) return 'Timing works for me. Let’s add the date to the shared workspace.';
    if (/thank/.test(t)) return 'Anytime!';
    if (/\?\s*$/.test(t)) return 'Good question. Let me check and come back to you shortly.';
    const generic = [
      'Makes sense. 👍',
      'Agreed. I’ve noted that on my side.',
      'Sounds good. What’s the next step?',
      'Perfect, that matches what I had in mind.',
    ];
    return generic[this.replyIdx++ % generic.length];
  }

  private hostName(): string {
    const host = Object.values(this.client.getSnapshot().state.participants).find((p) => p.role === 'host');
    return host?.name.split(' ')[0] ?? 'there';
  }

  /** Show "typing…" for `typingMs`, then send. */
  private say(text: string, typingMs: number, delay = 0): void {
    this.later(delay, () => {
      this.client.setTyping(true);
      this.later(typingMs, () => {
        this.client.setTyping(false);
        this.client.dispatch('msg.send', { text });
      });
    });
  }

  private debounced: Record<string, ReturnType<typeof setTimeout>> = {};
  private debounce(key: string, ms: number, fn: () => void): void {
    clearTimeout(this.debounced[key]);
    this.debounced[key] = this.later(ms, fn);
  }

  private later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }
}

/* One bot per session code, kept outside React so it survives navigation inside the tab. */
const registry = new Map<string, SimulatedPeer>();

export const simulatedGuest = {
  isRunning: (code: string) => registry.has(code),
  start(code: string) {
    if (registry.has(code)) return;
    const bot = new SimulatedPeer(code);
    registry.set(code, bot);
    bot.start();
  },
  stop(code: string) {
    registry.get(code)?.stop();
    registry.delete(code);
  },
};

export function formatMoney(n: number): string {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}
