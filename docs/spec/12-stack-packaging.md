## Tech stack and performance

Lands in: M1; targets measured from M1 on.

Choices and their status:

| Layer | Choice | Status |
| --- | --- | --- |
| Desktop shell | Electron, so Chromium renders the same on every OS | in use since M1 |
| UI | Svelte 5, Bits UI, Tailwind | decided |
| Dock grid | `dockview-core` behind our own Svelte adapter (`docs/decisions/0016-dock-grid-dockview.md`) | decided |
| Editor | CodeMirror 6 | decided |
| Chat transcript | virtua for virtualization, marked parsing into Svelte elements, Shiki highlighting lazily (grammars shared with the editor, `docs/decisions/0056-textmate-highlighting.md`), jsdiff for inline diffs (`docs/decisions/0034-chat-plugin.md`) | decided |
| Backend | TypeScript on Electron's Node run as a headless user service, typed protocol over a user-only socket, relayed to each page's `MessagePort` (`docs/decisions/0018-core-transport-messageport.md`) | decided |
| Agents | ACP first, provider-specific fallback | proposed |
| Storage | JSON settings files (`docs/decisions/0020-settings-files-json.md`); one SQLite database for the event log, transcripts, runs, annotations, views and the usage table, with migrations | decided |
| Runtime validation | Zod 4 in `contracts` for protocol messages, manifests and settings (`docs/decisions/0013-zod-schemas.md`) | decided |
| Build | Vite for the renderer; esbuild bundles main, the preload, the core and the plugin host; the yaa plugin build (esbuild plus the Svelte compiler) builds plugins, and ships with the app (`docs/decisions/0078-plugin-build-in-the-installed-app.md`); `pnpm run dev` drives them all | in use since M1 |
| Packaging | electron-builder, released through GitHub Actions and release-please | decided |
| Lint, format, tests | Biome, `tsc` (TypeScript 6, since `svelte-check` 4 does not support 7), `svelte-check`, Vitest | in use since the repo foundation |

### Tooling and assets

- **Package manager and runtime:** pnpm workspaces and Node (`docs/decisions/0002-pnpm-and-node.md`).
- **SQLite binding (decided):** Node's built-in `node:sqlite` in Electron's Node, imported only by the core's storage module (`docs/decisions/0019-native-modules-node-sqlite.md`).
- **Native modules (decided):** node-pty is the only one. Native dependencies must be N-API, so they load in Electron without `@electron/rebuild`; electron-builder's rebuild step is off. pnpm's `allowBuilds` lists `node-pty` and `electron`. node-pty compiles on install on Linux, which needs python3, make and a C++ compiler; on macOS and Windows it ships prebuilt programs, and a pnpm patch (`patches/node-pty@1.1.0.patch`) makes macOS's `spawn-helper` executable, which the npm package leaves it not.
- **Bundled binaries (decided):** ripgrep, from `@vscode/ripgrep`, whose platform packages are optional dependencies that hold a prebuilt binary and run no install script; the x64 Linux one is ripgrep 15.0.0, statically linked. The core bundle leaves the package external, so it finds the binary in `node_modules` (`docs/decisions/0045-bundled-ripgrep.md`).
- **Knowledge base (proposed):** sqlite-vec, a SQLite extension, ships unpacked beside the archive as ripgrep does; `llama-server` and every model download at run time when the user turns a capability on, and are never bundled (`16-knowledge-base.md`).
- **Icons:** `@lucide/svelte`, the Svelte 5 build of Lucide (ISC license), imported per icon so unused icons are tree-shaken. Plugins use the same set through `ui`.
- **Fonts:** bundled for offline use: Geist Sans for the interface and Geist Mono for code and terminal, redistributable under the SIL Open Font License. The variable fonts come from `@fontsource-variable/geist` and `@fontsource-variable/geist-mono`, whose stylesheets name them `Geist Variable` and `Geist Mono Variable`; the official `geist` package targets Next.js and does not export fonts. Bundled Symbols Nerd Font Mono supplies icons printed by shell prompts and terminal programs, as a fallback after Geist Mono (`docs/decisions/0035-nerd-font-symbols.md`). A theme token sets the font family. Icons and fonts ship with their licence files.
- **Platform:** x64 Linux, macOS on Apple silicon (arm64) and x64 Windows (see Packaging and distribution).

A Rust backend is not needed: the work is waiting on agents, git and the network. Rust enters only as a native module or sidecar if a measured bottleneck appears, for example file watching on very large repositories.

### Performance targets

These are proposed targets, measured from milestone 1 on. The smoke test (`docs/spec/13-repo-conventions.md`) reports them all on every run and fails only when a step fails, since shared CI runners are too noisy to gate on (`docs/decisions/0022-smoke-test.md`). The window counts as interactive once the dock is on screen, which the renderer marks as `yaa:interactive`. A worktree switch counts from the key to the frame that shows the other worktree's grid with its chat, open editor tab and terminal (`docs/decisions/0042-m2-measurements.md`, `docs/decisions/0083-m3-measurements.md`), and chat streaming by the frames dropped while the fake agent streams a long reply. Flash jump's times are the renderer's own measures of reading the screen as it opens and of searching after a key (`yaa:flash-opened`, `yaa:flash-searched`).

| Measure | Target |
| --- | --- |
| Window interactive after launch | 1.5 s or less on a mid-range laptop |
| Worktree switch, layout repainted | under 100 ms |
| Command palette open | under 50 ms |
| Flash jump open | under 16 ms, one frame |
| Flash jump, a key typed | under 4 ms, with the boxes of its matches |
| Chat streaming | batched to one render per animation frame, no dropped frames |

### Techniques

- Virtualize long lists: transcripts, file trees, Git's changes, diffs, issue lists. Lists of rows use `VirtualRows` from `@yaa/ui/scroll`, and their keys move focus by the rows' order, not by the rows on screen (`docs/decisions/0099-virtual-file-and-change-lists.md`).
- Highlight lazily and off the critical path, with a plain-text fallback for large files.
- Load plugins on their activation events, not at startup.
- Keep the compiled code of the app's and the plugins' JavaScript between launches: Chromium's code cache in the renderer (`docs/decisions/0068-startup-and-streaming.md`), Node's compile cache in the core and the plugin host (`docs/decisions/0100-node-compile-cache.md`).
- Read stored history when something shows it, not at startup.
- Keep agent, git and file-watching work out of the renderer; the UI only subscribes to events.

## Packaging and distribution

Lands in: M3, ahead of M6 (`docs/decisions/0059-packages-and-releases.md`); macOS and Windows: M6, brought forward at the user's request; the URL scheme handler: M6.

Linux is the platform yaa is built on; macOS and Windows get the same app from the same code, with what differs per system kept to the few modules that talk to it (Platform differences below).

- **Tooling:** electron-builder, which [supports AppImage, deb, rpm, snap, flatpak and pacman on Linux](https://www.electron.build/docs/targets). Each system's packages are built on that system: `pnpm run package` builds the current one's.
- **Targets:** Linux: AppImage (one file, no install, runs across distros), plus deb and rpm for apt and dnf users; Flatpak, Snap and pacman come later, driven by demand. macOS: a dmg, and a zip that electron-updater reads a release from. Windows: an NSIS installer that installs for the user alone, without an administrator. Releases are on GitHub only, never in an app store. File names carry no version, so the latest release has fixed download addresses.
- **Architectures:** x64 on Linux and Windows, arm64 (Apple silicon) on macOS. Linux and Windows on arm64, and Intel Macs, are out of scope.
- **Signing:** nothing is signed with a paid certificate. The macOS app is signed ad hoc, which Apple silicon needs to run it at all, without the hardened runtime, so Gatekeeper blocks its first start until the user allows it in System Settings, Privacy & Security, or removes the quarantine flag (`docs/install.md`). Windows' SmartScreen warns about each new installer until the user runs it anyway.
- **Updates:** a packaged app updates itself from the GitHub releases through electron-updater (`docs/decisions/0060-auto-update.md`). It checks after the start and every four hours, unless the `updates.automatic` setting is off, and a command checks at once. A newer release downloads by itself. The footer shows the download and then offers to restart into it, asking again while an agent is running or waiting. An AppImage and a Windows install also update when the app quits; a deb or rpm asks for a password and installs only on that restart. macOS lets only a signed app replace itself, so there a check that finds a newer release says it is out, and the footer's Download (or the palette's Download the new version) opens its release page. An automatic check that finds nothing or fails says nothing outside the log. Dev mode and a run from source never update. Updating a deb or rpm, and a Windows install, is (unverified).
- **Platform differences:** where the systems differ, each module asks which it runs on, and nothing else does:
  - Stopping a program: on Linux and macOS a signal to its process group, then a kill after five seconds; Windows has no groups or signals to ask a console program to end, so `taskkill /t /f` ends it and what it started at once.
  - Shells: terminals run the user's `$SHELL`; on Windows the shell `SHELL` names where set, else PowerShell (`pwsh` where installed). Setup and teardown commands, tasks and workflow shell steps run in a POSIX shell everywhere, so one written for one system runs on another: `/bin/sh`, or the user's login shell for workflow steps, and on Windows the bash that Git for Windows installs beside git, never a `bash` from the PATH, which may be WSL's.
  - Programs: found on the PATH by name, and on Windows by the extensions PATHEXT lists; a batch file, as npm installs programs on Windows, runs through cmd with its arguments quoted (cross-spawn). No program core starts opens a console window on Windows.
  - Start at login (`11-platform-services.md`, Background service): an XDG autostart entry on Linux, a launch agent on macOS, Electron's login item on Windows.
  - Notifications while no window runs: `notify-send` on Linux, `osascript` on macOS, none on Windows.
  - `yaa-kb` (`16-knowledge-base.md`, Without yaa): a shell script, on Windows a batch file, `yaa-kb.cmd`.
  - The menu: none, but on macOS the app and edit menus (`01-ui-layout-theming.md`).
  - Terminals on Windows use the ConPTY that node-pty ships, not the system's, whose ending of a terminal can leave the core unable to quit.
  - A terminal's folder: only Linux tells it, so only there a tab shows it and a restart opens the terminal in it again.
- **Desktop integration:** a desktop entry with icon and categories, and a URL scheme handler for deep links, for example opening a worktree from a link.
- **Outside the archive:** programs cannot run from inside the asar archive, so ripgrep and node-pty are unpacked beside it and core is given ripgrep's path. The built-in plugins are plain folders in the app's resources.
- **Environment:** an app started from a desktop launcher may lack what the user's shell adds to `PATH`, so a packaged app runs core and the plugin host with the login shell's environment, and without the variables an AppImage's launcher adds. A shell that cannot be asked is logged, and the app keeps its own environment. A launch does not wait for the shell: it starts with the variables the last launch read and reads them anew for the next one, so a change to a startup file takes effect one launch later (`docs/decisions/0068-startup-and-streaming.md`). Windows starts an app with the user's whole environment, so there the app keeps its own.
- **Runtime dependencies:** `git` on the PATH is required. Agent CLIs, `gh` and `glab` are detected at runtime and never bundled, and the app says what is missing and how to install it. Claude chats also need `npm` (see `05-agents-chat.md`).
- **Licences:** each package carries the licences of what it ships. Nothing is shipped whose licence does not allow redistribution.
- **Display servers:** Electron uses Wayland natively when available and X11 otherwise. Test both from the first build, and the AppImage on a real Ubuntu 24.04 host (unverified).
- **Chromium sandbox:** the AppImage's launcher adds `--no-sandbox` where unprivileged user namespaces are blocked, as on stock Ubuntu 23.10 and later; the deb installs an AppArmor profile that keeps the sandbox on. The app never adds `--no-sandbox` itself, and the doctor reports when it runs without the sandbox (`docs/spec/11-platform-services.md`).
- **glibc:** releases run on Ubuntu 22.04 (glibc 2.35) and later. Artifacts are built in an Ubuntu 22.04 container, because node-pty links against the build machine's glibc; the container comes with the build tools, from `.github/build-image`, and is kept in the repository's packages, tagged by its Dockerfile's hash. The build fails if a bundled binary needs a newer glibc than 2.35.
- **CI and releases:** GitHub Actions. Pull requests and pushes to `main` run the checks on a Linux runner, and a red check blocks merging to `main`. `main` runs everything; a pull request runs what the files it changes need (`docs/decisions/0095-checks-follow-the-change.md`). `main`, and pull requests that change packaging inputs, also build the packages and run the smoke test on the AppImage instead of on the development build. A pull request builds only the AppImage; `main` also builds the other Linux packages. The macOS and Windows packages are built on GitHub's runners for those systems, and smoke tested as packaged, only when a release is made, as those runners are often not free. The smoke test's own scripts are not a packaging input. release-please keeps a pull request with the next version and its changelog; merging it tags the version, builds the packages, attaches them with SHA256 checksums and a build provenance attestation to a draft GitHub release, and publishes it.
