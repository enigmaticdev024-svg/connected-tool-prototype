# Nexus Link: connected-session prototype

A frontend-only, working prototype of an **interactive connected tool**. A primary user (the **host**) and a **third party** (the **guest**) join a live session. In that session they chat, edit a shared workspace and run a formal **request → approve** workflow. Every change syncs in real time.

It needs no backend and no database. Real-time sync between browser tabs uses the browser's `BroadcastChannel` API, behind a transport interface that can be replaced by WebSocket, Firebase or Supabase without touching the UI.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
```

Requires Node 18+.

## Demo script (about 3 minutes)

| Option | How |
| --- | --- |
| **A. Two tabs** (most realistic) | Start a session in tab 1, then open the invite link (or enter the code) in tab 2. Each tab is a separate participant. |
| **B. Split screen** | Open `/demo`. Host and guest sit side by side, each on its own independent connection. |
| **C. Simulated guest** | Start a session and click **Add simulated guest**. A scripted third party joins, replies, approves or pushes back on requests and ticks checklist items. |

Suggested walkthrough:
1. **Create** a session and show the lobby: code, invite link, QR.
2. The guest **joins**. The host's lobby closes on its own and presence turns green.
3. **Chat**: show the typing indicator and the sent → delivered → read receipts. Attach a file.
4. **Workspace**: edit the goal or notes on one side and watch the field flash green on the other. Add and tick checklist items. As the host, **Lock** the workspace so the guest becomes read-only.
5. **Requests**: the host sends "Approve budget, $900". The guest **approves** with a note, and the status updates live. Requests above $5,000 get a "changes requested" reply from the simulated guest.
6. **Resilience**: open **Test controls**, click *Drop connection* and send a message. It shows as *queued* (clock icon). Click *Reconnect* and it is delivered. Try the latency presets too.
7. **End session**: both sides go read-only. Open the **Session summary** and export it as JSON or print it to PDF.

---

## Feature scope

### Mapped to the JD milestones

| Milestone | Delivered |
| --- | --- |
| **M1: architecture, clickable UI flow, connection setup** | Landing (create or join), invite lobby with code, link and QR, join page, `Transport` abstraction, connection status badge (connecting / live / reconnecting / offline) with live round-trip latency |
| **M2: core connected features and third-party workflow** | Presence (online, viewing or background tab, last seen), typing indicators, chat with receipts and file sharing, shared live workspace (brief fields + checklist), request → approve / reject / request changes / withdraw, with comment threads |
| **M3: testing, deployment-ready, handover** | Test controls (simulate offline, latency, seed data, simulated guest), split-screen demo route, session summary with export, a production build, and this documentation |

### Additions beyond the JD

- **Event-sourced audit trail.** Every action is an immutable event, and the activity log and summary are generated from it.
- **Offline queue.** Actions taken while disconnected are kept and flushed on reconnect, then a full resync runs.
- **Late-join and reconnect sync.** A client that joins late or reconnects asks its peers for their log and merges it.
- **Role-based permissions.** Only the host can lock the workspace or end the session. Only the counterparty can approve a request. These rules are enforced in the reducer, not only in the UI.
- **Notifications.** Toasts, a short notification sound (WebAudio, can be muted), and unread counts in the browser tab title.
- **Mobile-first layout.** Three panels on desktop and a bottom tab bar with badges on mobile. The app is installable as a PWA (manifest included).
- **Accessibility.** ARIA live regions for incoming messages, labelled controls, keyboard support (Enter to send, Esc to close dialogs) and visible focus rings.
- **Dark and light themes**, with no flash on load.
- A **"Recent sessions"** list on the landing page.

---

## Architecture

```
UI components ──► SessionClient ──► Transport ──► other participants
     ▲                 │
     └── snapshot ◄────┘  reduce(eventLog) → SessionState
```

- **`src/lib/types.ts`**: the domain model. *Durable events* (`msg.send`, `request.create`, `field.update`, …) go into the log. *Ephemeral signals* (presence, typing, ping, ack, sync) are sent but never stored.
- **`src/lib/session.ts`**: the pure `reduce(events) → state` function, log merging, and persistence (`localStorage` stands in for the database). Concurrent edits resolve as last-writer-wins, using a total order of `(timestamp, id)`.
- **`src/lib/transport/Transport.ts`**: the swap point. It has four methods: `connect`, `disconnect`, `send` and `subscribe`.
- **`src/lib/transport/BroadcastTransport.ts`**: the cross-tab implementation, plus simulated network conditions.
- **`src/client/SessionClient.ts`**: one participant's live connection. It applies actions optimistically, broadcasts them, merges incoming events, and tracks presence, acks, latency and the offline queue. It exposes `subscribe` and `getSnapshot` for React's `useSyncExternalStore`, which lets several clients run on one page (the split demo).
- **`src/client/SimulatedPeer.ts`**: the scripted guest. It is a real `SessionClient` with its own transport connection plus a small behaviour script.
- **`src/components/*`, `src/pages/*`**: the UI (React 18, TypeScript, Tailwind CSS, lucide icons).

### Going multi-device: replace the transport

Only one class needs to change. For example, a WebSocket relay that fans out messages by session code:

```ts
export class WebSocketTransport implements Transport {
  private ws?: WebSocket;
  private handlers = new Set<(m: Wire) => void>();
  connect(room: string) {
    this.ws = new WebSocket(`wss://api.example.com/rooms/${room}`);
    this.ws.onmessage = (e) => this.handlers.forEach((h) => h(JSON.parse(e.data)));
  }
  disconnect() { this.ws?.close(); }
  send(msg: Wire) { this.ws?.send(JSON.stringify(msg)); }
  subscribe(h: (m: Wire) => void) { this.handlers.add(h); return () => this.handlers.delete(h); }
}
```

The server relays each message to the other sockets in the same room. To persist sessions, it can also append `kind: 'event'` messages to a table (Postgres, Firestore and so on). Firebase Realtime Database and Supabase Realtime channels map onto the same four methods.

### Production hardening checklist (out of scope for this prototype)

- Authentication, and signed invite links that expire.
- Server-side validation of events. The reducer's permission rules can be reused as-is on a Node backend.
- Storing attachments in object storage (S3 or GCS) instead of data URLs.
- A CRDT (e.g. Yjs) for character-level merging if many people edit the same notes at once.

## Prototype limitations

- Sync works between tabs and windows of the **same browser** (that is what `BroadcastChannel` covers). Use the transport swap above for cross-device sync.
- Data lives in `localStorage` (about 5 MB), so attachments are capped at 750 KB.
- Identity is per tab (`sessionStorage`). Closing the tab and opening the invite link again joins you as a new participant.

## Project structure

```
src/
  App.tsx, main.tsx, index.css
  lib/        types.ts · session.ts · format.ts · theme.ts · transport/
  client/     SessionClient.ts · ClientContext.tsx · SimulatedPeer.ts
  pages/      Landing · Join · Session · DemoSplit · Summary
  components/ SessionView · Chat · Workspace · Requests · Timeline · Invite
              PresenceBar · ConnectionBadge · DemoControls · Toasts · ui
public/       icon.svg · manifest.webmanifest
```
