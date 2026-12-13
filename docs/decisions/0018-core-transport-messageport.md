# 0018 Core transport: a headless core on a user-only socket, a MessagePort per page

Status: decided, 2026-11-26. M0 spike, branch `spike/transport` (code in `spikes/transport/`, kept for reference, not merged). Changed 2026-12-13 for K4: the core became a headless user service (Decision below).

Context: the renderer and plugin host need a fast core channel inaccessible to other local processes and web pages, surviving page reloads and core crashes (`docs/spec/00-overview.md`). The spike forked core as an Electron `utilityProcess`, opened a hardened window (context isolation, sandbox, CSP) and compared five transports: a page `MessagePort`, that port with JSON strings, a preload port via `contextBridge`, `ipcRenderer` relayed through main, and a core WebSocket with token and `Origin` checks.

Versions: Electron 45.5.0 (Node 24.22.3 inside), `ws` 8.23.0, Linux on Wayland. Three runs; ranges below cover them.

## Findings

| Renderer to core | Round trip | 20k events of 200 chars | 200k events of 20 chars | 100 MB in 64 KB strings | One 10 MB message |
| --- | --- | --- | --- | --- | --- |
| Port in the page | 19 to 22 µs | 300k/s | 290k/s, frames up to 117 ms | 0.9 to 1.3 GB/s | 6 to 7 ms |
| Port, JSON strings | 22 to 24 µs | 300k/s | 285k/s | 0.6 to 1.4 GB/s | 10 to 12 ms |
| Port in the preload | 20 to 23 µs | 240k/s | 225k/s | 1.4 to 1.6 GB/s | 6 to 7 ms |
| Relay through main | 55 to 57 µs | 150k/s | 157k/s | 1.5 GB/s | 9 to 10 ms |
| WebSocket | 23 to 25 µs | 265k/s | 245k/s | 1.7 to 1.8 GB/s | 11 ms |

- **Main stays out of the data path.** With main's event loop blocked for 1 s, pings over the port kept flowing (worst round trip 7 to 26 ms); over the relay they stalled for the full second.
- **No network port.** `ss` showed no listening socket for main, core or renderer until the WebSocket was started, which then listened on `127.0.0.1`. The WebSocket checks worked: no token, a wrong token, no `Origin` and a foreign `Origin` were each refused with 403; the app's origin with the token was accepted.
- **Port hand-off:** the preload asks main for a port on every page load; main creates a `MessageChannelMain`, sends one end to the core and the other to the page, and the preload passes it into the page with `window.postMessage`. Load to first connected port took 80 ms from app ready, including the core's fork (48 to 51 ms to ready).
- **Reload:** the core received `close` for each of the old page's ports, the new page had a port 9 to 10 ms after reload, and core state was kept. A second window got its own port and both windows received broadcasts.
- **Core crash:** the page's port fired `close`; main forked a new core and handed out new ports 145 to 149 ms after the crash. In-memory state was lost, as expected.
- **Core lifetime:** the core exits with main, also when main is killed with SIGKILL.
- **Binary data:** `MessagePortMain.postMessage` only transfers ports, so an `ArrayBuffer` from the core is copied, not transferred. Copied 64 KB buffers still ran at 1.8 to 2 GB/s.
- **Many tiny messages block the page.** The 200k-event burst above held frames for up to 117 ms; 20k larger events dropped none. Ports have no backpressure.
- **Inside a utility process:** only `net` and `systemPreferences` (and two AI modules) are available from `electron`; `utilityProcess` is not, so the core cannot fork a utility process itself. `child_process` works: `git` ran, and Electron's own binary with `ELECTRON_RUN_AS_NODE=1` ran a Node script.
- **Plugin host:** a second `utilityProcess` forked by main (4 ms to spawn) with a port main brokers to the core: 15 µs median round trip. A host forked by the core as Electron-as-Node over Node IPC: 11 µs median, 33 ms to first reply.
- Not verified: native modules (node-pty, SQLite) inside the utility process, which is the native-modules spike; flow control under a real PTY.

## Decision

K4 needs bots, source syncs and workflow triggers to go on while yaa's window is closed, and the `yaa-kb` CLI and MCP server to reach the knowledge base through core, the only door that checks grants (`16-knowledge-base.md`). The user chose a headless core over keeping Electron running without a window.

- The core is a user service: Electron's binary run as Node (`ELECTRON_RUN_AS_NODE`), the runtime a `utilityProcess` gets. The app starts it detached when none runs; it can start at login. It listens on a Unix socket in a `0700` folder under `XDG_RUNTIME_DIR` or the temp folder (a named pipe on Windows), and writes the socket, a random token and its pid to `service.json` (mode `0600`) in the data folder. A connection's first line carries the token, compared in constant time, and a role (`app`, `window`, `kb`, `mcp`). Messages are JSON lines. Still no network port and no WebSocket.
- Every page load gets its own `MessagePort`, created by main on the preload's request and passed into the page. Main relays it to its own `window` connection on the socket. The page's typed client from `contracts` talks over that port.
- The core forks the plugin host and the knowledge base as Node children over Node IPC (`fromIpc` in `contracts`), which the spike measured faster than a brokered port (11 µs against 15 µs median). The preload does nothing else.
- Messages are plain objects sent by structured clone, validated by the core with the Zod schemas; no JSON encoding on top. Terminal output goes as strings or copied `ArrayBuffer`s.
- No WebSocket and no network port. Dev mode loads the Vite dev server in the Electron window with the same preload (`0015-plugin-ui-loading.md`), and a second window gets its own port, so nothing needs one. A plain browser tab cannot reach the core. If one is ever needed, the checks above (loopback, per-launch token, `Origin`) are the minimum, in a new decision.
- Accepted cost: the relay through main and JSON encoding put main back in the data path, which the spike measured at 55 µs a round trip against 20 µs, stalling while main is busy. Main now holds no business logic and no windows' state, so it is rarely busy; a page's events are coalesced per frame either way. Not measured yet: the socket relay's throughput on a 200k-event burst.
- Electron's `runAsNode` fuse stays on, since the core, the plugin host and the knowledge base all run as Electron-as-Node.
- Main reconnects when the core's connection drops, starting a core again within the crash budget, and hands every open page a new port.
- Rejected: keeping the port in the preload, which costs 20 % on event streams and buys nothing, since any page script could call the bridge as well. The core as a `utilityProcess` forked by main (the choice until K4): it dies with main, so nothing runs while the window is closed. Electron kept running without a window: it holds a Chromium process all day and still cannot start at login without the app. A relay in a utility process to keep main off the data path: one more process for a cost not shown to matter.

## Consequences for M1

- `apps/desktop` main: start or connect to the core, relay page ports, restart the core when its connection drops. No business logic.
- The protocol client and server in `contracts` work over a port-like interface (`postMessage` plus a message listener), so the same code runs in the page, the core and the plugin host.
- The core coalesces high-frequency events (chat deltas, terminal output) per frame-sized window instead of one message per token or read, and flow control lives in the protocol.
- The core rebuilds its state from SQLite after a restart; pages treat port `close` as "core restarting" and resubscribe on the new port.
- The renderer CSP has no `connect-src` for WebSockets.
