# Plugin rules

Source: `docs/spec/03-plugins.md`. The plugin API lands in M1 and stays unstable (`0.x`) until 1.0.0 (`docs/decisions/0114-plugin-api-unstable-until-1-0.md`).

## Package
- A plugin is a folder in `plugins/` with a manifest (`plugin.json`) and up to three entry modules: `main.ts`, the backend (plugin host), exporting `activate(context)`; `ui.ts`, the UI (Svelte, renderer), exporting `panels`, `overlays` or both; and `agent.ts`, a program core runs as an agent process. `plugins/hello` is the example of all three of manifest, backend and view, `plugins/git` of a view alone; `plugins/claude` is a provider with its own agent module, `plugins/copilot` one that starts a command on the machine.
- Manifest fields: id (the folder's name), version, activation events, `main`, `ui` and `styles` (the built files), contributions, `agent` and `devOnly`. Dependencies on other plugins arrive with services. The schema is in `contracts` (`plugin-manifest.ts`).
- A command that acts on what a panel or overlay shows names it in `panel` or `overlay` and is registered by the component (`panel.commands.register`, `overlay.commands.register`); a panel's keys work while that panel is focused, an overlay's while it is open, so add `when: !inputFocus` for keys that type or move in text, and `global: true` only for a key that must work anywhere. Never attach a key listener, except on the element a widget marks with `captureKeys`, such as a scene's game, which reads its own keys.
- Command, panel, overlay and provider ids are `<plugin id>` or `<plugin id>.<name>`. A panel's icon is an SVG file in the plugin folder.
- Build with `pnpm run plugins:build` (all built-in plugins) or `yaa-plugin-build <folder>`; the output goes to the paths the manifest names.
- A plugin is a deep module: other code sees only its manifest and entry modules (`packages/README.md`).

## Where code goes
- **Core** holds state, processes, git and the file system, and anything two features need.
- **The app and `ui`** hold how the window behaves: focus, keys, lists, tabs, popups. A plugin that needs behaviour another plugin has gets it moved there.
- **A plugin** holds its feature's views and logic, and what it knows about an outside program, such as an agent's CLI.
- A view asks core for git, files, search and storage through its context. Write a backend only for work no view does; never one that passes requests on.

## Using the API
- Import only `plugin-api`, `contracts`, `ui`, `syntax` and the pure helpers of `commands` (such as the fuzzy matcher). Never core, never another plugin's internals, never Electron, Node or the transport behind the API's back. `lint:boundaries` fails on plugin imports of core. `agent.ts` is its own process, not code on the API, and imports whatever that program is made of.
- If the API lacks something, change the API: the type in `plugin-api` and `contracts`, the implementation in core, and every built-in plugin it breaks, in one change. No workarounds and no compatibility shims.
- Add through contribution points (panels, overlays, header and footer items, commands and keybindings, settings, connectors, agent providers, chat renderers, editor extensions, context menu items).
- Emit only events declared under the plugin's own namespace.
- Expose functions to other plugins as services with `services.expose(name, api)`. Consumers declare the dependency in their manifest.
- Agent providers return detection, spawn configuration and capabilities. Core runs the process and owns the ACP connection.

## Keys
- Panels, sections and modals get generic 2D visual-row and scroll-first navigation automatically. Mark non-leftmost primary row actions with `navPrimary`, reading viewports with `navScroll`, compound cards with `navRow` and side-by-side columns with `navColumn` from `@yaa/ui/focus`.
- Register `list()` (`panel.list` or `overlay.list`) only for virtualized rows or custom selection, returning `false` at boundaries when adjacent controls should take over; never bind your own navigation keys or handle navigation keys in local `keydown` listeners.
- Always guard text input with `isTextEntry` / `isTextField` from `@yaa/ui/focus`, never `document.activeElement instanceof HTMLInputElement / HTMLTextAreaElement` (which breaks parked fields).
- Never bind a non-leader single key (such as `g`) that is a strict prefix of an active non-leader chord (`g g`) in an overlapping context (`check:keys`).
- Register a command that backs out of something, such as one on Escape, only while there is something to back out of. `registerCommands` from `@yaa/ui` registers a table of commands, and with a condition only while it holds.
- A view's choice that a reload keeps, such as list or tree, is a `createStoredValue` from `@yaa/ui`, and typed text a `createStoredDraft`: both keep what the user chose over a late read and show a failed read or write as the view's problem.
- A widget that takes the keyboard marks itself with `captureKeys` and lists what it gives up in a setting.

## Lifecycle and state
- Every registration returns a disposable. Dispose everything you register, so deactivation and hot reload clean up.
- Keep state in plugin storage, not module memory, so a reload is invisible.
- Load on activation events, not at startup. A contributed command activates its plugin when it runs; list `onStartup` only when the plugin must run before anything asks for it.

## Look
- Style with `ui` components and token CSS variables. No colour or spacing literals. Icons from `@lucide/svelte` through `ui`.
- Never bundle a copy of `svelte` or `ui`; import the app's.
- Never rely on Tailwind classes: the app's build only contains the classes the app uses.
- Extra styles go in scoped `<style>` blocks; the plugin build extracts them into one CSS file declared in the manifest.
- Components use runes. Build plugin UI only with the yaa plugin build, which links it to the app's Svelte runtime (`docs/decisions/0015-plugin-ui-loading.md`).
