## Sessions, persistence and recovery

Lands in: M1 for the database, migrations and the event log; M2 for the rest.

- Chat transcripts, the event log, run state, annotations and views are stored in one local SQLite database, `yaa.db` in the app's data folder (`~/.config/yaa` on Linux), and restored on start. Worktrees reopen with their tabs, terminals' working directories (see `07-editor-files-terminal.md`) and chats, and the window opens on the project overview or worktree it last showed, or on the first project's main checkout when that is gone. A crash of the app loses nothing it stored; a power cut or a crash of the system may lose the last writes, never the database (`docs/decisions/0068-startup-and-streaming.md`). Removing a worktree or project gives the disk back the space its chats took.
- A chat is stored with every event it sent and the agent's own session id. A run of message or thinking chunks is stored as one event, which keeps when its last chunk came, so a chat reads back in far fewer rows than it streamed. Its events are read when something first needs them, such as a panel showing its worktree; putting a worktree away does not read them again. After a restart its agents are not running: a chat's agent starts again when the chat next needs one, for a prompt or an option change, and resumes the session, so starting yaa costs no agent processes. A chat that never had a prompt starts a new session, since the agent keeps none for it. Restarting a chat's agent ends it and starts it the same way. Core resumes with ACP `session/resume`, or with `session/load` for an agent that only replays, whose replayed history is dropped because the chat has it (`docs/decisions/0014-acp-coverage.md`). An agent that can do neither fails the prompt with the reason, and a new chat is the way on.
- Schema changes go through numbered migrations from the first table on, tracked in `PRAGMA user_version`. Each migration runs in its own transaction; a failed one leaves the database at the last version that applied. Shipped migrations are never edited, and the core refuses to open a database from a newer app.
- Every event in the event log has a schema in `contracts` and is validated when written and when read.
- Dev mode uses its own data folder (`~/.config/yaa-dev`), so a development build never migrates the installed app's database. In a worktree with `YAA_WORKTREE_INDEX` above 0 the folder is `yaa-dev-<index>` and the Vite port 5173 plus the index, so the dev apps of two worktrees run side by side. `pnpm run dev` gives a folder without a database a demo project, with its repository, remote and worktrees inside the folder and, from M4, the fake connector for its change requests and issues (`04-connectors.md`), and a smaller second project with a worktree ready to finish, for what spans projects, so there is something to try features on without touching a real repository; `--fresh` removes the folder first.
- A supervisor in core watches agent and plugin-host processes. A crashed agent sets the worktree to Error with the last output kept; the chat's next prompt, from the user or a workflow, starts the agent again and resumes the session the same way.
- A turn that was running when the app closed is marked interrupted, not silently lost: the transcript says so, and the permission requests and questions it waited on show as unanswered.

## Permissions and secrets

Lands in: M2 for permission modes; M4 for the keyring, with the first secret (Jira).

- Agents run in a permission mode: Manual (ask for everything), Auto (ask for risky actions) or Bypass (ask for nothing). The `agents.permissionMode` setting, Manual unless changed, applies to every worktree that was not given a mode of its own from the palette, which can also put a worktree back on the default (`docs/decisions/0075-default-permission-mode.md`). A provider applies the mode where the agent supports it, by mapping modes to values of one of the agent's config options in its manifest; for an agent whose config option has no bypass value (`clientBypass`, such as Antigravity CLI), core adds a Bypass choice to that option, puts the agent in its Auto mode underneath, and auto-approves permission requests while Bypass is selected (`docs/decisions/0076-client-bypass-mode.md`). Core sets it when a chat's agent starts or resumes (an agent that reports no options on resume is set again, whatever the options last said) and when the worktree's mode changes; a change of the default leaves running agents as they are. An agent that offers none of a mode's values stays in its own mode. A mode picked in a chat's composer is saved: as the default, or in a worktree with a mode of its own as that mode. Only a value that applying a mode gives back is saved, so a pick such as Plan stays the chat's (`docs/decisions/0097-a-picked-permission-mode-is-saved.md`). The chat's composer shows the mode the agent is really in, under the agent's name for it or the shorter one its provider's manifest gives (`docs/decisions/0038-permission-modes.md`).
- Permission requests from agents are events, so they can be answered in the chat, in a panel, or by a workflow step.
- Secrets (Jira token, API keys, sign-in tokens) are kept in the OS keyring by core, one entry per plugin and key under the service `yaa` (`docs/decisions/0088-os-keyring.md`), never in plain text in the JSON config, the database or the repository. A system without an OS keyring (on Linux, no Secret Service) refuses to store or read a secret rather than keep it in plain text. A secret stored by an earlier version, encrypted by main's `safeStorage`, moves into the keyring on its first read while the app is open.

## Background service

Lands in: Knowledge base track, K4 (`docs/decisions/0018-core-transport-messageport.md`).

- Core runs as a user service, apart from the window (`00-overview.md`, Transport). The app starts it when none runs and connects to the one that does; a second app instance only brings the window forward.
- Settings › Background: **Keep running when yaa closes** (`service.keepRunning`, off by default) keeps core, and with it bots, source syncs, workflow triggers and the scheduler, going after the window closes; **Start at login** (`service.startAtLogin`) starts it in the background when the user logs in, and keeps it running too. A packaged app writes the login item: on Linux an XDG autostart entry that runs the app with `--background`, which starts core and quits (an AppImage stays as the core's anchor, since its files go when it exits); elsewhere the OS's login item.
- The page shows core's pid and whether it keeps running, installs the `yaa-kb` command into `~/.local/bin` (or says why it can't), and shows the MCP config to paste into a client, with Copy (`16-knowledge-base.md`, Without yaa).
- **Quit yaa** (palette) stops core as well; closing the window with Keep running on leaves it. A notification core raises while no window runs goes through the desktop's notification service (`notify-send` on Linux).
- Dev mode starts its own core with the dev data folder, which exits with the last dev window.

## Notifications

Lands in: M5.

An OS notification when a worktree needs you while yaa's window is not in front (`docs/decisions/0126-os-notifications.md`).

- The events: a worktree enters Needs attention, Error, Unread reply or Ready to finish (a merged request included), or the checks of its request finish, passed or failed. A workflow run sets its worktree's state, so a run waiting on the user is Needs attention and needs no event of its own; the workflows' Notify step shows its notification the same way (`10-workflows.md`, W1).
- Nothing shows while notifications are off or snoozed, or the window is in front. A worktree has at most one notification: a new one replaces its last.
- The title is `<project> · <branch>`; the body is the state's name, then the switcher's reason line (`02-worktrees.md`), such as `Needs attention: Run pnpm test?`, or for checks `Checks failed: 1 failed · 4 passed`. The icon is the app icon with its ring in the state's colour of the yaa theme, green for checks that passed and red for checks that failed. There are no action buttons.
- Clicking a notification brings the window to the front and opens the worktree, as the switcher does. On Linux the window is hidden and shown again, since on Wayland it cannot take the focus otherwise.
- Each notification plays its event's sound, made by the window in code: Chime, Pop, Blip, Yap or None. The window frame flashes until the window is focused, unless Flash the window is off, and the app's badge counts the worktrees waiting on you, as the rail's badge does, where the desktop's dock shows one. There is no tray icon.
- The Notifications settings page has a switch for notifications as a whole, which also stops the flashing and empties the badge, and one for flashing the window; for each event, whether it notifies and its sound, with a button that plays it; and the volume. A project's settings page can turn each event on or off for the project, or leave it to the app's setting; with notifications off its choices are disabled.
- Snooze notifications (`leader n s`) offers 30 minutes, 1 hour, 4 hours, or until Resume notifications (`leader n r`). A restart ends a snooze.

## Search

Lands in: M3 for text search; search across transcripts, annotations and runs: Later.

- Text search across the active worktree in a popup with a preview of each match (`07-editor-files-terminal.md`, Text search).
- A search across chat transcripts, annotations and runs, backed by the local database.

## Conflicts, rebase and stash

Lands in: M3.

The git plugin handles conflicts, merge, rebase, stash and resolving with an agent (`06-git-review-pr.md`); the editor merges files (`07-editor-files-terminal.md`).

## First run and environment check

Lands in: M6.

A first-run flow and a doctor command check for `git`, each agent CLI, `gh` and `glab`, show each one's sign-in state, and say what to install or run. The doctor also reports when the app runs without Chromium's sandbox and how to fix it: on Ubuntu, install the deb, or add an AppArmor profile for the AppImage (`docs/spec/12-stack-packaging.md`). The same check is available any time from the palette.

- **What it checks** (`doctor.check`, in core): git on this machine, by `git --version`, and its identity, `user.name` and `user.email`, without which commits fail; each agent provider the loaded plugins contribute, as `providers.check` finds it on this machine; each connector that signs in with a terminal command, which runs a CLI (`gh`, `glab`), as `connectors.inspect` finds it; and whether the app runs inside Chromium's sandbox, which main tells core at start: the AppImage's launcher passes `--no-sandbox` where the system blocks the user namespaces the sandbox needs. A check that fails says why rather than stopping the others.
- **What it says:** each item is Ready, Signed out, Needs a step, Not installed or Not working, each with its own glyph and colour, with its version and account. One that is not ready says what was found, the plugin's own words for a missing CLI, then the step: the command that signs in or sets git's identity, with a copy button, and Sign in in a terminal, which runs the sign-in in a terminal of the open worktree, when one is open; and for a missing CLI, How to install, which opens the page the provider or connector names as `install` (`03-plugins.md`) in the browser.
- **The dialog:** a medium dialog over the window, its items grouped under Tools, Agents, Connectors and App, what needs a step first, with a line on top that says what runs while it checks, then whether yaa can work (git and at least one agent ready) and how many items need a step. An agent or connector that is not installed while another of its group is ready is optional: one quiet line with How to install, not counted as a step. R or its button checks again; Escape closes it. The palette's Check environment opens it and checks anew.
- **First run:** the first time the app starts with a window, the dialog opens by itself as Welcome to yaa, with a line on what yaa works with and where to find the check again. Core keeps that it has shown (`app_state`), so it opens by itself only once per data folder.

## Settings and keybinding files

Lands in: M1 for app-level files; M6 for project and worktree layers, export and import.

Settings and keybindings are human-editable files with a schema, layered as app, project, then worktree. Core settings and plugin settings share the mechanism, and the settings page is rendered from the same schema. A settings file can be exported and imported.

- The app-level files are `settings.json` and `keybindings.json` in the app's config folder (`~/.config/yaa` on Linux, `~/.config/yaa-dev` in dev mode). They are plain JSON (`docs/decisions/0020-settings-files-json.md`). A missing or blank file means the defaults.
- `settings.json` is one object keyed `namespace.name`. Each setting has a schema with a default and a spec, which the settings screen renders: core's are in `contracts`, a plugin's in its manifest (`03-plugins.md`), keyed under its id. A value its schema rejects falls back to the default, and an unknown key is ignored; both are reported as problems, and the rest of the file applies. A file that is not a JSON object applies no settings.
- `keybindings.json` is an array of `{ "key", "command", "when", "global" }` entries, `when` and `global` optional. `key` is lower-case modifiers (`ctrl`, `shift`, `alt`, `meta`) and a key name joined by `+`, for example `ctrl+shift+p`, a non-leader chord separated by spaces, for example `g g` (`01-ui-layout-theming.md`), or `leader` followed by such keys, separated by spaces, for a sequence in the leader menu, for example `leader g s`. `keyboard.leader` in `settings.json` is the key `leader` stands for, `space` by default; tooltips and the palette show it in its place. User entries are checked before the defaults, and a command starting with `-` removes the default binding with that key and command. Modifiers may come in any order. An entry with a mistake, an unknown field or a `when` that does not parse included, is dropped and reported; the others apply. How a key resolves is in `01-ui-layout-theming.md`.
- Core reads both files at start and watches them, so a save applies without a restart. When a save changes what a file resolves to, core sends the new state with its problems to every subscribed client. Problems are logged as warnings.

## Settings screen

Lands in: M3 (moved ahead of M6 so features add their options as they land: `docs/decisions/0048-settings-screen.md`).

- Opened with Ctrl ,, the Settings button in the left rail, or the section leader menu (`leader tab s`), and left with Ctrl ,, another rail button, or `leader tab tab` (`01-ui-layout-theming.md`). While it is open the left menu lists its pages, core's (Appearance, Worktrees, Notifications, Generated text, Keyboard, Updates, Agents, Connectors), then one per plugin with settings, then one per project, under a search field. The Appearance page includes `appearance.title` for the open left menu's title; a project's page holds the choices it makes for itself: its default agent for new chats (`05-agents-chat.md`), its issue tracker, merge method and target branch (`04-connectors.md`), and which events notify (Notifications above). The grid's place shows the page, the header's views hide, and the header's path reads Settings, then the page. The grid keeps its state underneath.
- A page has titled groups of settings. Each row (`yaa-row`) shows the setting's title, description and control, and a reset button while the value is not the default. `Ctrl L` moves from the Settings menu into the page's settings; `J`, `K`, `H`, `L`, `G G`, `Shift G`, `Ctrl D` and `Ctrl U` move between controls and secondary reset buttons while highlighting the focused row and keeping it scrolled into view; `Escape` (outside popups and text fields) or `Ctrl H` returns focus to the Settings menu. Controls follow the spec's type: a switch, a number with step buttons and its unit, a text field (a box of several lines for a long text), a list of the connected agents' models for a model, a key written as in `keybindings.json`, side-by-side options for a choice of up to three and a list for more, a colour swatch with its hex value, or a grid of fields for a list of texts. A setting whose `enabledBy` switch is off is dimmed and disabled.
- The Agents page has the default permission mode and, below it, lists every provider the loaded plugins contribute, each Connected, Signed out, Not installed or Not working, with its version, what pays when the agent says, how to sign in or what is wrong, its models with the one a new chat starts on marked, and what it supports. It checks them when it opens and one again by its button (`05-agents-chat.md`).
- The Connectors page groups every connector the loaded plugins contribute by category (source control, source control and issue trackers, issue trackers), shows each Connected, Signed out, Not installed or Not working, its version, CLI hosts or account details, and lets the user sign in (terminal command or credential form) or sign out, checking each connector when it opens and one again by its button (`04-connectors.md`).
- The search keeps the settings whose page, group, key, title or description hold every typed word, across all pages, without the Agents page's list.
- A change applies at once and is written to `settings.json` (`settings.set`); a value equal to its default is taken out of the file. A file that does not parse is left for the user to fix, and the change is refused with a message in the footer. The page lists the file's problems above the settings.
- Plugin panels get every setting's value, and each change, through `panel.settings` (`03-plugins.md`); a panel renders only once they are read.

## Logs and debug panel

Lands in: M1 for log files; M2 for the debug panel.

Core, plugin host, agent protocol and workflow logs go to one place with levels and filters, shown in a debug panel and written to files with rotation. The same logs feed the plugin-authoring tools for agents.

- The core writes the file. Main, the plugin host and the renderer send their lines to it, each line tagged with its source (main, core, renderer, plugin host, agent, workflow); a line main logs while the core restarts reaches the next core. The renderer logs the failures the footer shows, and those it keeps out of the footer, at warn (`01-ui-layout-theming.md`).
- One JSON object per line in `yaa.log` in the app's log folder (`~/.config/yaa/logs` on Linux), written synchronously so the lines before a crash are on disk. The file rotates at 5 MB and the last three rotated files are kept (`yaa.1.log` is the newest).
- A line may name the worktree it is about, such as a setup step, an agent's stderr and protocol, a terminal or a file watch.
- Levels are debug, info, warn and error. Production writes info and above; dev mode writes debug too and echoes every line to the terminal. An uncaught exception in the core is logged before the core exits and main restarts it; each page then reads again from the new core what it shows: the projects and worktree states, the open worktree's status, settings, key bindings, plugins and the app's update. A core that exits before it is ready, for example on a database from a newer app, or exits three times within a minute, is not restarted: main shows an error naming the log file and quits.
- Core keeps the last 10,000 lines in memory at every level, debug included in production, numbered so a client that reads them while new ones arrive gets each once. They go with the core when it restarts; the file has the rest.
- The debug panel, the built-in `debug` plugin, shows them as they arrive, at the end unless scrolled up: time, level, source, message and data. Filters pick a minimum level (info and above at first), one source or all, and the panel's worktree or all; each opens from the palette by command too.

## Plugin API versions and licence

Lands in: M6 for the licence allow-list (notices from M3); Later (1.0.0) for plugin API version checks (`docs/decisions/0114-plugin-api-unstable-until-1-0.md`).

- The manifest declares the plugin API version it targets, and the plugin manager refuses or warns on a mismatch. It also checks the Svelte version a plugin was built with (see `03-plugins.md`). Plugins are installed by placing a folder in the plugin directory; there is no marketplace.
- The app sends no telemetry. The licence is MIT (`docs/decisions/0001-licence-mit.md`). Third-party licences are collected into a generated notices file that ships with the app (from M3, with the packages), and CI fails when a dependency has a licence outside an allow-list (`pnpm run check:licences`, part of `check:static`): MIT and MIT-0, ISC, 0BSD, BSD-2-Clause and BSD-3-Clause, Apache-2.0, and the other permissive BlueOak-1.0.0, Python-2.0 and Unlicense, and OFL-1.1 for fonts. A licence expression passes when one of its choices is all allowed licences, such as `(MPL-2.0 OR Apache-2.0)`. A package whose manifest names no licence pnpm reads is listed by hand with the licence its own licence file gives.
