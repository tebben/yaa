# 0078 The installed app builds the user's plugins

Status: decided, 2026-12-01. Supersedes `0005-plugin-hot-reload-dev-only.md` and the rejection of compiling in production in `0015-plugin-ui-loading.md`.

Context: agent-authored plugins (M3 step 11) need a build and a reload after each change. With the build in dev mode only, the feature would work only when yaa runs from its sources.

Decision:
- Every build of the app ships the plugin watcher, esbuild, the Svelte compiler, the modules a plugin imports, and `svelte-check` with TypeScript, which check a user's plugin's types.
- The user's plugins are in `plugins/` in the data folder. Core builds them at start and watches them, packaged or not. A Svelte upgrade therefore needs no rebuild command for them.
- Built-in plugins stay prebuilt and are watched in dev mode only.
- A built-in plugin wins over a user's plugin of the same id.

Rejected: keeping the build to dev mode, which leaves the installed app unable to run a plugin from its sources; downloading the build on first use, as the Claude adapter is, since it must match the app's Svelte and plugin API exactly.

Consequences: the unpacked app grows by the modules and the type checker (about 130 MB, most of it the Lucide icons, TypeScript and Shiki) and by esbuild (about 11 MB). Core loads esbuild and the compiler at every start. A watched plugin's replaced modules stay in memory until the window or the plugin host restarts, now in the installed app too.
