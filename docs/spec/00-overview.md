## Overview

Lands in: M1; the goals and working principles guide every milestone.

A keyboard-first desktop agent workspace. Its first job is code: every unit of work is a git worktree with its own agent chat, diff review, terminal and usage counter. The core stays small; almost everything else (git panel, PR/MR, Jira, chat extras) is a plugin built on the same API that third parties and agents use.

### Goals

- Fast: the UI never blocks on agents, git or the network; panel and worktree switches feel instant.
- Keyboard-navigable everywhere, with an optional vim layer, but a graphical grid UI and not a TUI.
- Worktree-first: projects show their default branch and worktrees; creating, switching and closing worktrees is the main flow.
- Simple and beautiful: a small set of design tokens and a small set of reusable components.
- Extensible: plugins add panels, header and footer items, commands, settings, connectors and agent providers, expose functions to other plugins, and can be written by an agent and hot-reloaded.

### Non-goals for v1

- Not a VS Code replacement: no debugger, no VS Code extension compatibility, no language features beyond highlighting.
- No hosted service: everything runs locally.
- No custom agent: the app drives existing agents, GitHub Copilot CLI and Claude Code first, then Pi and Hermes.

### Working principles

- Iterative: ship a thin vertical slice first (see `docs/plan.md`), then widen.
- No duplication: one primitive per job, composed upward; extract on the second use.

## Architecture

Lands in: M1.

The UI is a thin client: a separate backend process owns worktrees, agents, git and plugins, and the UI subscribes to its events.

```mermaid
flowchart LR
  main[Electron main: window, connects to core]
  renderer[Renderer: Svelte UI]
  core[Core: state, event bus, git, workflows, supervisor]
  host[Plugin host: backend plugin code]
  agents[Agent processes, one per chat session]
  ptys[PTYs, one per terminal]
  db[(SQLite)]
  kb[Knowledge base process]
  models[Model runtime, one per loaded model]
  main <-->|socket, relays each page's port| core
  core -->|forks| host
  core -->|forks| kb
  renderer <-->|typed protocol through main| core
  cli[yaa-kb CLI and MCP clients] <-->|socket| core
  core <-->|typed RPC| host
  core <-->|ACP over stdio| agents
  core <--> ptys
  core --> db
  core <-->|typed protocol| kb
  kb <--> models
```

- **Renderer:** sends commands and renders events. It keeps no business state, so a reload or a second window sees the same state.
- **Core:** owns state and the event bus. Plugin code runs in its own host process, so a crashing plugin does not stop the core or the agents.
- **Agents and terminals:** core spawns, supervises and talks to every agent process and PTY, one agent per chat session, started in its worktree directory. A provider plugin supplies detection, spawn configuration and capability data, but never holds the process or the ACP connection. A plugin host crash therefore leaves running agents and terminals untouched. For a project on an SSH host they run on that host, started and supervised by core over its SSH connection (`02-worktrees.md`, SSH projects). Electron's main process only creates the window, starts the core when none runs, relays each page's port to it, and shows the system dialogs only it can open, such as the folder and file pickers, when the core asks.
- **Knowledge base:** a third process, which core's supervisor forks, runs the knowledge base engine and its model runtime. Core is its only client and checks every request against the caller's grant (`16-knowledge-base.md`).
- **Contracts:** one typed protocol package shared by the UI, the core and the plugin API. Every message, plugin manifest and settings file has a runtime schema in this package, and the core validates input from the renderer, plugins and disk against it. TypeScript types are inferred from the schemas, so there is one definition per message.

### Transport (decided, see `docs/decisions/0018-core-transport-messageport.md`)

The core can run shell commands, so the channel to it must not be open to other local processes or to web pages.

- The core is a headless user service: Electron's binary run as Node (`ELECTRON_RUN_AS_NODE`), so bots, syncs, triggers and the scheduler go on while no window is open. The app starts it when none runs; with Background off (`11-platform-services.md`) it stops 15 seconds after its last connection closes.
- It listens on a Unix socket in a folder only the user can open (a named pipe on Windows), never a network port, and writes the socket's path, a random token and its pid to `service.json` in the data folder, readable by the user only. Every connection's first line names the token and a role: `app` (main's control channel), `window` (one page), `kb` (the `yaa-kb` CLI) or `mcp` (`yaa-kb mcp`). A wrong token closes the connection. Messages are JSON lines.
- Each page load still gets its own `MessagePort`, which main creates on the preload's request and relays to its own `window` connection. Main does nothing else on that path.
- Core forks the plugin host and the knowledge base process as Node children over Node IPC; its supervisor starts and restarts them. Main shows the system dialogs the core asks for (folder and file pickers, notifications, the update) and restarts the core when its connection drops.
- The renderer runs with context isolation on, the sandbox on, `nodeIntegration` off and a strict content security policy: scripts only from the app, no permissions for web content, no navigation away from the app's origin and no second window: a web link opens in the browser. Inline styles are allowed, because Svelte transitions and dockview set them. The built renderer is served from `yaa://app/`, so it has a real origin. The preload's only job is handing the page its port: the page asks by posting a message to its own window, and the preload answers with the port the same way. It exposes nothing through `contextBridge`, so page scripts have no bridge API to call.
