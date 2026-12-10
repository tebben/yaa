# 0068 Faster startup and streaming, and what was left alone

Status: decided, 2026-11-30.

Context: a review of startup and responsiveness against the usual causes of a slow Electron app. Measured on the desktop of `0022-smoke-test.md`, under Xvfb, with the production build.

Decision:
- **Code cache.** `yaa://` is registered with `codeCache`, which Chromium otherwise gives http(s) only. A restored editor showed its text 850 to 880 ms after launch instead of 945 ms (medians of 8, two runs), and the window was interactive after about 300 ms instead of 321 ms. A file changed under the same URL, with the same length and modification time, ran its new code.
- **SQLite waits for no disk on commit** (`synchronous=NORMAL` with WAL). The core stores every agent event on its only thread, and an insert took 0.68 ms with `FULL` against 0.003 ms. The cost: a power cut or system crash may lose the last commits. The database stays consistent, and a crash of the app loses nothing.
- **Chat events are read per chat, when first needed,** and `agent.sessions` answers for one worktree. Reading 100 chats of 500 events took 98 ms of every start (launch 364 ms, and 306 ms after all of this), and a panel was sent every worktree's chats.
- **The preload uses `zod/mini`** for its two window messages, from their own entry of `contracts`: 13 kB instead of 201 kB.

Left alone:
- **Virtualizing the files tree and the Git changes,** which `docs/spec/12-stack-packaging.md` asks for and still holds. With 3,000 rows, expanding a folder took 0.3 s and unfolding the Git section 1.8 s. `content-visibility` gained under a tenth. Virtual rows need keyboard focus that no longer counts the DOM's buttons, and Git's sticky section headings need a new layout, so it is a change of its own.
- ~~**Splitting the editor's bundle.**~~ Reversed 2026-12-10: the plugin build splits a UI module, so what it loads with `import()` is a chunk in `chunks/` beside it, named by its content's hash so a rebuilt one has a new URL, and loaded when first needed. A rebuild removes the chunks it replaced, and the app's build copies them. The editor's module fell from 12.3 MB to 4.2 MB: Monaco's languages and Mermaid with its parsers are 194 chunks now. A chunk's CSS is never loaded, so a lazy module's styles fail the build, unless the UI's CSS file already has them all, as with Monaco's, which the editor imports too.
- **Replaying the event log at start:** 19 ms for 20,000 events, far more than a database holds today.
- ~~**Caching the login shell's environment**~~, reversed 2026-12-10: a packaged launch no longer waits for the login shell, whose startup files can take a second, before it forks the core. It starts with the variables the last launch read, kept in `login-environment.json` in the data folder (readable by the user only, since startup files may export tokens), and reads them anew for the next launch. The cost is the one named before: a change to `PATH` in a startup file reaches core and the plugin host one launch later. The first launch, and one whose `SHELL` changed, still waits.
- **Background throttling stays off:** a throttled page pauses the programs in its terminals.
