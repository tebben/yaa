<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Plugin system

Lands in: M1 for the host and the first contribution points; the API grows through M4 and is frozen in M6 (`docs/decisions/0011-plugin-api-unstable-until-m6.md`). Hot reload, the user's plugins and the agent-authoring tools: M3.

Core provides the shell and a set of registries. Every feature, including the git panel, chat, files, terminal, GitHub and Jira, is a plugin that uses the same public API, so third-party and agent-written plugins have the same power as built-in ones. Trust model for v1: plugins run with full user permissions, like VS Code extensions, and declare what they use in the manifest for transparency; per-plugin permission prompts can be added later.

**Package**

A plugin is a folder with a manifest (`plugin.json`: id, version, activation events, contributions, dependencies on other plugins) and up to three entry modules: a backend module that runs in the plugin host process, a UI module of Svelte components loaded in the renderer, and, for an agent provider, an agent module that core runs as a process of its own. Plugins import shared UI primitives from the app's design system so they match the look.

- The manifest schema is in `contracts`. The folder's name is the plugin's id, lower-case letters, digits and `-`. `main`, `ui`, `styles` and `agent` name the built backend module, UI module, CSS file and agent module, paths inside the folder. A plugin marked `devOnly` is loaded in dev mode only. Dependencies on other plugins arrive with services.
- The plugin build compiles `main.ts`, `ui.ts` and `agent.ts` at the folder's root to those paths. The backend module exports `activate(context)`; the UI module exports `panels`, one component per contributed panel, which gets its panel context as the `panel` prop, `overlays`, one per contributed overlay, which gets its overlay context as the `overlay` prop, `sections`, one per contributed section, which gets its section context as the `section` prop, and `footerItems`, one per contributed footer item, which gets its context as the `item` prop. Each is left out when the plugin contributes none, and a module that lacks a contributed component does not load. The UI module is minified; CSS it imports and fonts its CSS names go into the CSS file, and `import start from "<module>?worker"` bundles a module that `start` runs in a new worker.
- Command, panel, overlay, section, footer item and provider ids are the plugin's id or start with it and a dot (`hello.greet`). A plugin binds keys only to its own commands, and only the binding of a panel's, overlay's or section's command can be `global` (see `01-ui-layout-theming.md`).
- A command with `panel`, one of the plugin's panels, runs in that panel's UI: the panel registers its handler, and the command can run, and the palette lists it, only while the view on screen has that panel. Without a `title` it is reached by its keys only. A panel's command with `reveal` can run whenever a worktree is open: it goes to the panel first, in whichever view has it. A command with `overlay` runs in that overlay's UI in the same way: it can run while the overlay is open, and with `reveal` whenever a worktree's grid is on screen, opening the overlay first. A command with `section`, one of the plugin's sections (never combined with `panel` or `overlay`), runs in that section's UI while that section is active, and with `reveal` can run from anywhere, switching to that section first. Any other command runs in the backend and needs a title.
- The leader menu (`01-ui-layout-theming.md`): a binding's `key` may be a leader sequence. A command may name an `icon`, an SVG file in the plugin folder. A panel or section may name `goToKeys`, the sequences that go to it. `keyGroups` declares groups: a sequence, a title, an icon and a tone. The first to declare a group's sequence names it, the app before plugins.
- A panel with `opensFiles` is where files opened from anywhere in the app go, and one with `showsTerminals` where the app shows a terminal; the first plugin that declares one wins. A provider's `login` is the command that signs its agent in, and its optional `icon` is an SVG file in the plugin folder.
- Activation events: `onStartup` activates the plugin when core starts; running a contributed command or asking for a contributed provider activates its plugin first (`docs/decisions/0021-plugin-host-lifecycle-and-panel-icons.md`).
- Built-in plugins live in `plugins/` and are built with the app. The user's plugins live in `plugins/` in the data folder, as sources the app builds (`docs/decisions/0078-plugin-build-in-the-installed-app.md`). Core reads both folders at start, built-ins first. A plugin whose manifest has any problem, an id taken by an earlier plugin or a `when` that does not parse included, is not loaded, and the problems are logged.
- Besides what the app shares with it at run time (`svelte` and `@yaa/ui`), a user's plugin can import `@yaa/plugin-api`, `@yaa/contracts`, `@yaa/commands`, `@yaa/syntax` and `@lucide/svelte`, with what those depend on, such as `zod`. Other packages come from a `node_modules` of its own.

**Contribution points**

| Point | What a plugin adds |
| --- | --- |
| Panels | a part of the grid, scoped to the app, a project or a worktree; its `category` groups it in the panel picker, and its icon is an SVG file in the plugin folder, shown before the UI module loads |
| Overlays | a view over the whole window, such as a search popup, opened by one of its commands (`docs/decisions/0044-overlays.md`) |
| Sections | a top-level destination in the left rail (`id`, `title`, SVG `icon`, `placement` `top` or `bottom`, optional `menu` drawer defaulting to true, and optional `goToKeys`), with its own drawer, main content, breadcrumbs and header-end controls |
| Footer items | a component in the footer while a worktree is open (`id`, `title`) |
| Header items | components in named slots (proposed) |
| Commands and keybindings | actions in the palette, default keys and leader sequences, and the groups of the leader menu |
| Settings | a page of the settings screen, rendered from the specs of its settings (`11-platform-services.md`); a custom panel instead (proposed) |
| Connectors | signed-in access to a service in one or more categories (source control, issue tracker): detection, sign-in state, sign-in, and the service other plugins call (`04-connectors.md`) |
| Agent providers | detection, spawn configuration, capabilities, permission mode mapping and models for an agent CLI; core runs the process |
| Chat renderers | custom rendering for a message part or tool-call kind |
| Editor extensions | Monaco decorations, gutter actions, widgets |
| Context menu items | actions on files, worktrees, issues and messages |

**API surface**

- A typed context object gives access to commands, views, settings, storage, git, worktrees, agent sessions and the event bus.
- **Worktree** (UI): a panel or overlay reads git's files, ignored files and folders, each ignored file, the latest commit of a file, uncommitted changes and text from HEAD or the index; stages, unstages and discards changes, commits, and has a commit message generated (`05-agents-chat.md`). It also reads a conflicted file's three sides and a file at a commit; the checkout's state (upstream, default branch, what git is stopped in), branches, stashes, the commit log and a commit's details; and has core fetch, push, pull, merge, rebase, continue, skip, abort, settle a conflict and handle stashes, watching and cancelling what talks to a remote (`06-git-review-pr.md`). In the worktree's folder it reads folders, text and bounded binary files, writes a text file, creates, renames and removes, and watches for changes. A write names the version it replaces and changes nothing if the file is at another. Core does the work, always for the view's own worktree, and refuses a path that leaves the folder or touches `.git` (`docs/decisions/0052-views-ask-core-for-worktrees.md`).
- **Search** (UI): the lines of the view's worktree that match a text or a regular expression, as they are on disk, through the bundled ripgrep (`07-editor-files-terminal.md`, `docs/decisions/0045-bundled-ripgrep.md`). A plugin has one search running per worktree: a newer one ends it, and it answers `superseded`. One that takes more than 10 seconds fails.
- **Images** (UI): fetch a bounded HTTPS image after the user has agreed to load it. The response is limited to supported image types; redirects must also use HTTPS.
- **Providers** (backend): register an agent for a contributed provider: detect it, read its sign-in state, list the MCP servers and skills its agent would load, and say how to start it with some switched off (`05-agents-chat.md`, `09-mcp-skills.md`).
- **Programs** (backend): find a program on the PATH, and run one to its end for its output.
- **User files** (backend): read a file or folder outside the worktrees, such as an agent's own configuration, by its absolute path or one from `~`.
- **Storage** (UI): JSON values by key, apart for each plugin: panels and overlays keep them per worktree in the database until the worktree is finished, and sections keep them app-wide in `plugin_app_storage`.
- **A panel and its backend:** the plugin defines a protocol with `defineProtocol`; the backend `serve`s it, and a panel calls it and subscribes to its events, which are the events the plugin declares. A call activates the plugin. A panel is told when the backend started over after a host crash. A backend is for work of the plugin's own, never for passing a view's requests on to core. A panel knows its worktree and has everything it registered disposed when it closes. It stays mounted while another view is on screen (`01-ui-layout-theming.md`, Panels).
- **Terminals** (UI): a panel lists and watches its worktree's terminals, creates and closes them, shows one in the terminal panel, and connects a screen to one, which core feeds and keeps in step with the program. It talks to core directly, so terminals need no backend. A panel can also mark an element as capturing the keyboard, as a terminal does, and say when keys there are not text, so that the leader reaches the app (see `01-ui-layout-theming.md`). A widget with a normal mode frames itself with `focusFrame` from `@yaa/ui/focus`: keys that move focus land on the frame.
- **Footer items** (UI): drawn after the footer's own information, one per open worktree, with the component's error caught. An item gets its worktree, the providers' names and its worktree's usage, which it watches (`08-usage-cost.md`). Everything it registered is disposed when the open worktree changes.
- **Overlays** (UI): the app opens one at a time over a worktree's grid, inside the `modalInset` space over the dimmed window, with the component's error caught. It is mounted when opened and destroyed when closed, and everything it registered is disposed then. What a panel and an overlay both get (the worktree, the backend, commands, opening a document and the settings) is the view context; a panel adds what belongs to the grid, an overlay `close()`, which gives focus back to where it was. The app also closes it on Escape, when the open worktree changes and when leaving the Projects section.
- **Sections** (UI): rendered in the main area while active (`SectionProps` with `section` of type `SectionContext`), wrapped in an error boundary keyed by plugin version. A section portals its left-menu drawer items with `{@attach section.menu}` and optional right-end header controls with `{@attach section.headerEnd}`; their elements stay mounted in a hidden node when the drawer collapses. It sets header breadcrumbs after its own title and icon via `setCrumbs`, uses `backend`, section-scoped `commands`, `list` (for app list navigation while in the section), `pick`, `settings`, app-wide `storage`, and read-only `projects` (`watch` projects and active selections, and `openWorktree` to switch to a worktree in Projects). Everything registered through `SectionContext` is disposed when switching away from the section.
- **A panel and the app:** a panel can show its own content in the panel header in place of its title, be asked first when it is closed by command, open a file or diff in the editor, take the documents to open, and show a list in the palette (`docs/decisions/0030-editor-monaco.md`).
- **Shown file** (UI): a panel that opens files says which it has on screen, and any panel can follow it, as the files tree does.
- **Lists** (UI): a panel, overlay or section gives the app's list keys its list while it is in front, saying when they are not its own, such as in a text area.
- **Command keys** (UI): a panel can read a command's current keybindings, including user overrides, to show them in tooltips.
- **Settings** (UI): a panel watches every setting's value, its plugin's among them, called at once and after each change; a panel renders only once they are read. A view writes its own plugin's settings, and no others.
- **Agent sessions** (UI): a panel lists the providers and their state, follows its worktree's sessions with their events, starts one, sends prompts, cancels, restarts its agent, runs a provider's sign-in in a terminal, changes config options and answers permission requests and questions. It also follows and sets the worktree's active chat. It can also have the system's file picker choose files (`docs/decisions/0034-chat-plugin.md`).
- **Agent context** (UI): a panel watches what the providers find for its worktree and what is switched off at each layer, and changes that (`09-mcp-skills.md`). It talks to core directly.
- **Annotations** (UI): a panel follows its worktree's annotations, adds, changes and removes them, and sends the open ones to the active chat (`06-git-review-pr.md`). It talks to core directly.
- **Logs** (UI): a panel reads the lines core keeps and follows the ones logged after, as the debug panel does (`11-platform-services.md`). It talks to core directly.
- **Events:** core emits typed events (`worktree.*`, `agent.*`, `git.*`, including agent questions, permission requests, tool calls and usage). Plugins subscribe, and may emit their own events under their namespace. This is how a plugin can show a questionnaire panel when an agent asks a question, or a panel of the skills an agent loaded.
- **Services:** a plugin exposes functions to others with `services.expose(name, api)`. Consumers declare the dependency in their manifest and receive a versioned handle, so load order is resolved by the manager.

**Process model**

Backend plugin code runs in a separate plugin host process, so a crashing plugin does not take down the core or the agents. Agent processes and PTYs belong to core, not to the plugin host (see `00-overview.md`). An agent provider plugin returns detection results, spawn configuration and capabilities; core starts the process and owns the ACP connection. UI modules run in the renderer. Both are loaded lazily on their activation events.

- Core starts the host on first use and talks to it over its own typed protocol in `contracts`: activate a plugin, run a command, and the host's log lines. Backend commands run in the host; the palette and keys reach them through core. The same port carries the plugin API's requests from the host to core.
- When the host crashes, core forgets what it had activated and starts a new host on the next use, at once if an `onStartup` plugin needs one. After 3 crashes within a minute it stops restarting the host until yaa restarts, and plugin commands fail with that reason in the footer.
- A UI module loads when one of its panels, overlays, sections or footer items first renders.

**Plugin UI in the renderer**

- Plugin UI runs on the app's single Svelte runtime and the app's `ui` package, never a bundled copy. Two Svelte runtimes in one page break context and reactivity. The app exposes a registry of the shared modules' real namespaces (every public client entry of `svelte`, the private entries compiled code imports, and the `ui` package's `@yaa/ui`, `@yaa/ui/focus` and `@yaa/ui/scroll`), and the yaa plugin build compiles a plugin's imports of them into reads from that registry. Import maps do not work, because compiled Svelte code reads live bindings from the runtime (`docs/decisions/0015-plugin-ui-loading.md`).
- The plugin build (esbuild plus the Svelte compiler) compiles in runes mode and stamps the Svelte version into the output. The loader runs a plugin only on the exact Svelte version it was built with; on a mismatch the plugin manager refuses it and shows the command that rebuilds it. A plugin folder ships its built output beside its source, and third-party plugins are rebuilt when an app upgrade changes Svelte.
- The app's Tailwind CSS is compiled at app build time, so it does not contain classes that only a plugin uses. Plugins never rely on Tailwind classes: they style with `ui` components, the token CSS variables and scoped `<style>` blocks, which the plugin build extracts into one CSS file declared in the manifest.
- Plugin UI modules, styles and icons are served from `yaa://plugins/<id>/`, which the renderer's CSP allows. The app renders each plugin panel, overlay and section inside its own tree, so context reaches it, wrapped in an error boundary keyed by the plugin version, so a plugin that throws shows an error in place and a fixed version renders again.

**API stability**

The plugin API is public from M1: built-in, third-party and agent-written plugins all use it. Until the freeze in M6 it is unstable, version `0.x`, and changes whenever a plugin needs something it lacks.

- A plugin that needs a capability the API does not offer gets it by changing the API: add or change the type in `plugin-api` and `contracts`, implement it in core, and update every built-in plugin that the change breaks, in the same change.
- No workarounds: a plugin never imports core or another plugin's internals, never calls Electron, Node or the transport behind the API's back, never sends undeclared events, and never reimplements something core already does. The boundary lint enforces the import part.
- No compatibility shims before the freeze: a changed API is changed everywhere, not kept in two versions.
- At the freeze the API becomes `1.0`, and from then on manifests declare the version they target (see Plugin API versions in `11-platform-services.md`).

**Hot reload**

- A watcher reloads a plugin on change: a user's plugin always, a built-in one in dev mode. A backend change restarts the plugin host (`docs/decisions/0049-plugin-reload-restarts-the-host.md`); the UI module is re-imported under a new version and swapped in place, with its new CSS loaded before the old is removed, and what its manifest registered is replaced. Imported UI modules are never evicted, so memory grows with each change until the window reloads.
- Plugin state lives in storage, not in module memory, so a reload is invisible to the user.
- A failed build or load keeps the previous version running and shows the error in the Plugins panel (`leader x p`), along with refused manifests, activation and render errors, and Svelte version mismatches with their rebuild command.
- Plugin UI in Svelte needs a build step, so core runs the plugin build as an incremental watcher, which also builds the user's plugins at start. Built-in plugins ship prebuilt.

**Agent-authored plugins**

- An agent writes plugins into the user's folder. A repository holds none that the app loads (`docs/decisions/0081-no-project-plugin-folder.md`).
- Every chat's agent gets the app's MCP server, `yaa`, unless it is switched off in the settings or for the worktree (`09-mcp-skills.md`, `docs/decisions/0079-agent-tools-over-mcp.md`). Its instructions point the agent at the authoring guide.
- `plugin_scaffold` makes a plugin in the user's folder from a template, and refuses a folder or id that is taken. `plugin_api_reference` gives the guide and the API's types. `plugin_validate` builds the plugin as it is, reloads it, activates its backend and reports what is wrong with the manifest, the types, the build, the activation and the UI. `plugin_logs` returns the latest lines by and about it.
- The agent calls `plugin_validate` after its edits and gets the reload's result, so it can iterate without the user in the loop. A UI that no open panel or overlay has shown is only known to build, and the report says so.
