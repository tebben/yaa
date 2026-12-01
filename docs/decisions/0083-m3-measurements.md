# 0083 M3 measurements with editor tabs, diffs and terminals open

Status: decided, 2026-12-01.

Context: the M3 exit check (`docs/plan.md`, M3 step 14) asks the smoke test to open a file, a diff and a terminal, run a command from the leader menu, and measure worktree switching again with tabs and terminals open, against the targets in `docs/spec/12-stack-packaging.md`.

Decision:
- **Setup.** Both worktrees in the smoke test now hold full M3 grids. The main checkout keeps multiple editor tabs, a diff, two persisted shell terminals, files, git and chat; the second worktree (`2-stream`) streams `/stream`, then opens two kept file tabs, an unstaged diff tab and two shell terminals, and restores them across restarts. The smoke test also annotates a diff in `useAnnotations` and hot-reloads both the UI and backend of the user's plugin in `useUserPlugin`.
- **Worktree switch.** From the key's event to the frame after the header names the other branch and its grid shows its chat reply, active editor text and terminal (`.xterm`), extending `docs/decisions/0042-m2-measurements.md`. Measured at 1440 x 900 across 11 switches between built grids, and as the median of the first switch after each of three launches.
- **Inherited environment.** `apps/desktop/scripts/smoke/app.ts` strips `YAA_*` variables from the spawned app's environment so `pnpm run smoke` works inside a running dev `yaa` worktree without picking up its `YAA_DEV_SERVER_URL`, `YAA_PLUGINS_DIR` or `YAA_WORKTREE_INDEX`. `scripts/pre-push.ts` clears `OZONE_PLATFORM` and `ELECTRON_ENABLE_WAYLAND` alongside `WAYLAND_DISPLAY` on Linux so Electron runs under `xvfb-run` on Wayland hosts.

M3 measurements, Electron 45.5.0, dev mode, production renderer, 5 runs on desktop under Xvfb at 60 Hz (CI `ubuntu-latest` numbers will follow from the pull request run):

| Machine | First launch | Launch (median of 3) | Palette open (median of 5) | Switch (median of 11) | First visit after a launch (median of 3) | Chat streaming |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop, Ryzen AI Max+ 395, 32 threads, Xvfb, 5 runs | 408 to 422 ms | 390 to 425 ms | 13 to 16 ms | 38 to 45 ms | 108 to 126 ms (over) | 0 dropped of 110 frames at 16.7 ms, longest 17 ms |

Launch (`390 to 425 ms`), palette open (`13 to 16 ms`), switching between built grids (`38 to 45 ms`) and chat streaming (0 dropped frames) stay inside their targets (`1,500 ms`, `50 ms`, `100 ms`, none dropped). Launch grew from `306 ms` in `docs/decisions/0068-startup-and-streaming.md` and `323 to 351 ms` in `docs/decisions/0042-m2-measurements.md`, in part because core now starts the plugin builder and watcher and builds user plugins (`docs/decisions/0078-plugin-build-in-the-installed-app.md`). Switching between built grids grew from `17 to 26 ms` in M2 to `38 to 45 ms` with full editor tabs, diffs and terminals open on both worktrees and checked in the paint condition. First visit after a launch grew from `80 to 95 ms` to `108 to 126 ms`, over the `100 ms` target even on the desktop, because it builds the second worktree's dock, restores its editor tabs, loads the active file into Monaco, attaches two terminals and reads its chat history.

Consequences: worktree switching between already-opened worktrees meets the `100 ms` target with full M3 panels, while the first switch to a worktree after a launch remains above `100 ms` and is the timing to watch if M4 panels add work on first open.
