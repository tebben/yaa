# Implementation plan

Milestones are ordered, not dated. Each has an exit check and may measure targets in `docs/spec/12-stack-packaging.md`. Each spec section names its milestone; do not build later items early. The plugin API is public and unstable until 1.0.0 (`docs/decisions/0114-plugin-api-unstable-until-1-0.md`). Completed steps below remain as references; current requirements live in `docs/spec/`.

## Where we stand

Before M0, M0, M1, M2, M3, M4 and M5 are done: reviews, notifications and workflows (the Workflows track, W0 to W5) are built. M6 is under way: packaging and releases (brought forward by M3 step 15), flash jump, the doctor, following the system's light or dark mode, themes from folders and plugins, the licence allow-list, yaa Light, the project and worktree settings layers with the Settings screen's redesign, yaa links with the `yaa-open://` scheme, unsigned macOS and Windows packages, and, brought forward, model servers (OpenAI-compatible servers for generated text, bots and knowledge spaces) with the Agents page's redesign and agent updates are built. Release 0.3.0 (2026-12-14) is the first to ship workflows, the knowledge base, these M6 items and the macOS and Windows packages.

Next: the OCR bake-off and trying K4 against real services, now that K4 is built. SSH projects are built beside it: steps 1 to 7 are done. Yap is too: steps 1 to 10 are done. The knowledge base is a track of its own: K0, K1, K3 and K4 are built, and K2 is built but for the OCR bake-off; waiting on a real machine: embedding speed and memory, search at p95, the OCR bake-off on real English, Dutch and French pages, the summary model's speed and quality, the reranker's time on 40 passages (and whether llama-server b12939 loads Qwen3.5). The Pi provider was brought forward from Later (`docs/decisions/0125-pi-adapter-bundled.md`). Real agents (Claude Code, Copilot, Antigravity, Pi) are not yet tried on a host, only the fake agent.

## Before M0: repo foundation (done)
1. Init monorepo: pnpm workspaces, Node, strict TypeScript, Biome, `svelte-check`, Vitest. pnpm and Node are decided (`docs/decisions/0002-pnpm-and-node.md`).
2. Add Zod 4 to `contracts` for runtime schemas (`docs/decisions/0013-zod-schemas.md`).
3. Run the `setup-ts-deep-modules` skill from `.claude/skills/` (dependency-cruiser, entry points only, `lint:boundaries`), and write our own `setup-svelte-structure` skill (thin `.svelte`, `.svelte.ts` controllers, pure `.ts`, `lint:svelte-size`). See `docs/spec/13-repo-conventions.md`.
4. Write `docs/rules/*.md` (typescript, svelte, plugins, testing; `docs.md` exists) and update the commands in `AGENTS.md` once they run.
5. `check` script: lint (with the strict rules in `docs/spec/13-repo-conventions.md`), typecheck (`tsc` and `svelte-check`), boundaries, svelte size, `check:docs`, unit tests for changed packages only. `check:all` runs everything.
6. CI: a GitHub Actions workflow runs `pnpm run check:all` on every push and pull request (`docs/spec/12-stack-packaging.md`). Branch protection on `main` requires it.

Exit: `pnpm install && pnpm run check` passes on a clean clone and in CI, and a deliberate boundary violation, an unexplained `@ts-ignore` and a spec section without `Lands in:` each make it fail.

## M0: spikes (done)
Rules for every spike:
- One spike per agent session, on its own `spike/<name>` branch. Spike code never merges; only the decision file and the spec edits it causes land on `main`.
- Time box: half a day of agent work. When the box runs out, write down what is known and what is not, and decide from that.
- The decision file records the question, what was tried with versions, measurements where the question is about speed, the answer, and what M1 should build. Keep the branch for reference and link it.
- No foundation or M1 code is written during a spike, even when it looks reusable. M1 rewrites what it needs, following the rules.

- ACP with Copilot CLI and Claude Code (adapter package name may have changed): models, thinking effort, skills, MCP list, usage, resume, login, and whether a one-shot `complete()` is possible.
- libghostty-vt inside Electron vs xterm.js + node-pty fallback.
- Svelte plugin hot reload in dev mode only, with one shared Svelte runtime and plugin styling without the app's Tailwind build (`docs/spec/03-plugins.md`).
- Dock grid: evaluate existing docking libraries first, build custom only if none fits (`docs/decisions/0016-dock-grid-dockview.md`).
- Core transport: `utilityProcess` + `MessagePort` vs a token-protected local WebSocket (`docs/spec/00-overview.md`).
- Electron + pnpm with native modules (node-pty, SQLite or `node:sqlite`); AppImage on Wayland.

Exit: one decision file per spike, and the specs updated where a spike changed them.

## M1: skeleton
Electron shell with a hardened renderer, core process, typed protocol with runtime validation, SQLite with migrations and the event log, log files, app-level settings and keybinding files, dock grid, panels with focus, keybindings with focus contexts, command palette, tokens and theming, plugin host with the first contribution points, and the fake ACP agent.

Build order:
1. Typed protocol in `contracts` (client and server over a port-like interface, Zod-validated both ways), the core as a `utilityProcess`, Electron main and preload (hardened window, replaced menu, port per page load, core restart), and a Svelte page that shows a reply from the core. `pnpm run dev` runs it.
2. Storage and logs: `node:sqlite` with numbered migrations, the event log, log files with levels and rotation.
3. App-level settings and keybinding files with schemas, read and watched by core.
4. Tokens and theming: CSS variables generated from `tokens.json`, Tailwind mapped to them, bundled Geist fonts, the first `ui` primitives.
5. Shell and dock grid: left menu, header, footer and right rail placeholders; the `dockview-core` adapter in `ui`, panels with focus, layout saved and restored.
6. Commands, keybindings with `when` contexts, and the command palette.
7. Plugin host: the second `utilityProcess`, manifest schema, `plugin-api` with commands, keybindings and panels, the plugin build, the shared-module registry, and one built-in plugin.
8. Fake ACP agent: scripted event files, core's ACP session over `@agentclientprotocol/sdk`, normalized events, a placeholder panel that streams a turn.
9. Exit check: measure launch and palette open time, add the smoke test.

Exit: the app starts, panels can be arranged and focused by keyboard, the palette runs a command from a plugin, and the fake agent streams a turn into a placeholder panel. Measure launch time and palette open time.

## M2: worktrees and chat (first product slice)
Projects, worktree create, switch and finish, setup hooks, the per-repository git queue, the first real provider end to end (Claude Code, which the M0 spike showed is better covered by ACP: `docs/decisions/0014-acp-coverage.md`), chat with composer, parallel agents, derived state with the combining rules, attention overview, session restore, permission modes, debug panel. Then the second provider, then MCP and skills per worktree. The terminal stays in M3; until then setup output and agent sign-in work without it (`docs/decisions/0023-setup-output-and-sign-in-before-the-terminal.md`).

Build order, one pull request each:
1. Projects and the git service: add a project by folder, the project list in the left menu, stored in the database; core's git service with the per-repository queue for shared-state operations.
2. Worktrees: create from the default or any branch with the naming template and default prefix, the stable `YAA_WORKTREE_INDEX`, switch by key and from the left menu with each worktree's own layout, and finish with the warnings for uncommitted or unpushed work.
3. Setup and teardown steps: files copied by glob and commands run in the worktree, output logged per worktree, a failed step sets Error.
4. Derived state: the pure reducer from events to each source's state and the combining order, with unit tests; badges in the left menu and footer, and the key that jumps to the next worktree that needs attention. The fake agent drives it until step 5.
5. Provider contribution point (plugin-api, contracts, core): detection, auth state, spawn configuration and capabilities; core starts the agent in the worktree and supervises it. The Claude Code provider plugin, with sign-in per decision 0023. The fake agent becomes a dev-mode provider behind the same interface.
6. Chat panel, replacing the placeholder: virtualized transcript with markdown, lazily highlighted code, collapsible thinking, tool calls, inline diffs and plans, rendered once per animation frame; composer with model, effort and mode pickers from config options, slash commands and attachments; the header; several chats per worktree. File paths open the editor from M3.
7. Session restore and recovery: worktrees reopen with their layout and chats, a running turn is marked interrupted, a crashed agent sets Error and resumes where the agent supports it.
8. Permission modes per worktree, shown in the chat header.
9. Debug panel: the logs with level, source and worktree filters.
10. Copilot CLI provider, including how it detects a signed-out state (`docs/decisions/0039-copilot-sign-in-state.md`).
11. MCP servers and skills per worktree (`docs/spec/09-mcp-skills.md`), with their counts in the chat's composer.
12. Exit check: the smoke test opens a worktree, measure worktree switch time and chat streaming.

Exit: you build yaa's next feature inside yaa. Two worktrees run real agents in parallel; one asking a permission question shows Needs attention, and a key jumps to it. Measure worktree switch time and chat streaming.

## M3: code
Editor (CodeMirror 6), files, git panel, diff, annotations (notes in diffs or code sent back to the agent), terminal, generated commit messages, text search, conflicts, rebase and stash. Dev-mode plugin hot reload and the agent-authoring tools.

Build order, one pull request each. M3 starts when M2 has met its exit check, except steps 1 to 3, built beside M2. A step can start once the steps it names under "after" are merged, so the others can be built in parallel. A done step is marked as such. Each step is a built-in plugin or extends one, and adds the plugin API it needs (`docs/spec/03-plugins.md`).

1. **Done.** Files panel (`docs/spec/07-editor-files-terminal.md`): the tree of the active worktree from `git ls-files` plus untracked files, kept fresh by a file watcher, with git status decorations, the ignored toggle, the fuzzy filter, and new, rename and delete. It is the first plugin that works on a worktree, so it adds the API for that: a panel knows its worktree, a UI module calls its backend and receives its events, and a backend reads worktrees and git.
2. **Done.** Editor, after 1: a code editor with a theme from the tokens (Monaco until `docs/decisions/0030-editor-codemirror.md` replaced it with CodeMirror 6), tabs per worktree (preview, pinned, dirty, next, previous, close, reopen), saving, quick-open by fuzzy path, and tabs restored on start through plugin storage. Markdown files have a read view with images, Mermaid and an optional outline. Files open here at the line; the file paths in chat do once M2 step 6 renders them, through the same call.
3. **Done.** Terminal, after 1: node-pty and a headless mirror per terminal in core, the xterm.js panel with its WebGL addon, several terminals per worktree with `YAA_WORKTREE_INDEX` set, re-attach after a reload, working directories restored, and the theme's terminal palette. Settle what `docs/decisions/0017-terminal-xterm-first.md` left unverified: output flow control, IME, the Kitty keyboard protocol, and CJK and emoji fallback. CI gets what node-pty needs to compile (`docs/spec/12-stack-packaging.md`).
4. **Done.** Setup, teardown and sign-in in the terminal, after 3: replaces the M2 stand-ins of `docs/decisions/0023-setup-output-and-sign-in-before-the-terminal.md`.
5. **Done.** Git panel and diffs, after 2 (`docs/spec/06-git-review-pr.md`): changed files as a list or a tree, staged and unstaged, stage, unstage and discard per file and folder, diffs as editor tabs, and the commit box with stage-all and commit.
6. **Done.** Generated text, after 5: one-shot calls that core runs over ACP (`docs/decisions/0061-generated-text.md`), the model and prompt per task in `settings.json`, the commit box's generate button, and LLM-generated branch names for new worktrees.
7. **Done.** Annotations, after 5: annotations stored by core and drawn by the editor in diffs and editor tabs (`docs/decisions/0050-core-owns-annotations.md`), re-anchoring with stale marking as pure functions with tests, the review panel, and the key that sends the open ones to the active chat, which core holds.
8. **Done.** Text search, after 2: ripgrep over the active worktree, in a popup with the matches beside a preview of the selected one, and a key to open it (`docs/spec/07-editor-files-terminal.md`).
9. **Done.** Conflicts, rebase and stash, after 5 (`docs/spec/06-git-review-pr.md`, `docs/decisions/0072-sync-conflicts-and-the-commit-graph.md`): fetch, publish, push and pull; updating from a branch by merge or rebase; the conflicted files, a merge view in the editor, abort, continue and skip, stash, and "resolve with agent"; and the commit graph panel.
10. **Done.** Dev-mode plugin hot reload, after 2: the watcher and incremental build, a plugin host restart for backend changes, the UI swap with undoing what the renderer registered for the plugin (`docs/decisions/0049-plugin-reload-restarts-the-host.md`), the error boundary keyed by plugin version, and the plugin manager panel with load errors and Svelte version mismatches. State that must survive a reload moves to plugin storage.
11. **Done.** Agent-authored plugins, after 10 (`docs/spec/03-plugins.md`): the user's plugin folder, built by the installed app too (`docs/decisions/0078-plugin-build-in-the-installed-app.md`), and the tools that scaffold a plugin, read the API reference, validate it, tail its logs and return each reload's result, over MCP (`docs/decisions/0079-agent-tools-over-mcp.md`).
12. **Done.** Settings screen, after 2 and 3 (`docs/decisions/0048-settings-screen.md`): the page rendered from setting specs that core and plugins declare, written back to `settings.json`; appearance settings over the tokens; the editor's and the terminal's settings, vim keys among them.
13. **Done.** Leader menu, whose keys the steps built after it add as they land (`docs/spec/01-ui-layout-theming.md`, `docs/decisions/0054-leader-menu.md`). Two pull requests: key sequences in the keymap, `keyboard.leader`, the check that built-in sequences do not clash, the menu, the app's groups and every default key, with the manifest additions and the built-in plugins' keys; then the terminal's insert and normal modes and the leader in the editor's vim normal mode, after checking that the vim package reports reliably when a command is half typed (`docs/decisions/0031-editor-vim-keys.md`).
14. **Done.** Exit check, after all the others (`docs/decisions/0083-m3-measurements.md`): the smoke test opens a file, a diff and a terminal, runs a command from the leader menu, and the worktree switch time is measured again with tabs and terminals open.
15. **Done.** Packages and releases, ahead of M6 (`docs/spec/12-stack-packaging.md`, `docs/decisions/0059-packages-and-releases.md`): AppImage, deb and rpm, releases from GitHub Actions, and auto-update (`docs/decisions/0060-auto-update.md`).
16. **Done.** Chat panel redesign (`docs/spec/05-agents-chat.md`), keyboard use included, in eight pull requests: the column, the user's bubble and one markdown style; the composer and menus on its buttons; the agent's activity as rows that fold; questions one step at a time; model and tokens per response; queued messages and steering; `@` file mentions; the edited-files bar.
17. **Done.** Built-in themes and the theme picker, ahead of M6 (`docs/spec/01-ui-layout-theming.md`, `docs/decisions/0067-built-in-themes.md`).
18. **Done.** Views, ahead of M4, whose panels need the room (`docs/decisions/0069-views.md`, `docs/decisions/0070-panels-across-views.md`). One pull request, since the app is not usable between its parts, in this order: views stored per project and shown from the header, with panels kept across them; splitting with the panel picker, empty views with presets, and opening a panel across views; renaming, reordering, duplicating and deleting views, and the view names setting. Before 14.
19. **Done.** Artifacts, after 2 and 16 (`docs/spec/05-agents-chat.md`, `docs/decisions/0109-artifacts.md`, issue #158): `artifact_publish` and `artifact_list` on the `yaa` MCP server, the copies core keeps, the `yaa-artifact` scheme, cards in the transcript, the chat's shelf of artifacts and changed files, artifact tabs with a viewer per kind, opening on publish, and Keep for files written outside the worktree.

Exit: review an agent's change in the diff, annotate two lines, send them, and see the agent fix them. An agent writes a small plugin in yaa and sees it reload.

## M4: integrations
Connectors for GitHub (`gh`), GitLab (`glab`) and Jira Cloud with the keyring, plus a fake connector for dev mode, signed in from settings; the pull requests plugin; issue trackers chosen per project, with worktrees started from an issue and new issues from a form or a chat; usage of tokens and agent time; the project overview as a grid of project panels (`docs/decisions/0084-connectors-and-issue-trackers.md`, `0085-usage-without-cost.md`, `0086-project-overview-grid.md`).

Build order, one pull request each. A step can start once the steps it names under "after" are merged. Each feature is a built-in plugin or extends one, and adds the plugin API it needs.

1. **Done.** Usage (`docs/spec/08-usage-cost.md`): the usage table written at each turn's end, with agent time less the waits on the user; a finished worktree kept in the database as removed, with its usage, for step 3's overview to show; the footer chip with the worktree's tokens and agent time, cached tokens apart and by provider and model in its tooltip. Short number formatting, agent time and the totals are pure functions with tests.
2. **Done.** Connectors (`docs/spec/04-connectors.md`): the contribution point in plugin-api, contracts and core (detection, sign-in state, sign-in by a terminal command or a form, and a service other plugins call through core); the shared cache per repository that polls what is on screen, with backoff and rate limits; secrets in the keyring; the Connectors settings page. The fake connector with scripted requests, CI runs and issues, wired into the demo project. The GitHub, GitLab and Jira plugins with their connectors' detection, sign-in and the calls later steps need, GitLab hosts from `glab auth status`. Settle what `glab` covers and how core reaches the keyring.
3. **Done.** Project overview, after 1 (`docs/spec/02-worktrees.md`): project panels in the plugin API, the overview grid with the panel picker and its saved layout, replacing the placeholder; the Worktrees and Usage panels, and the git graph as a project panel on all branches.
4. **Done.** Pull requests, after 2 and 3 (`docs/spec/06-git-review-pr.md`): the source-control interface over `gh` and `glab`, picked by the remote; the worktree panel with create, the generated title and description, state, reviews and checks per job, fix with agent for a failed job, open in browser, ready and merge; Done on merge with the offer to finish; the footer chip and the left-menu badge; the overview's requests panel, with a new worktree from a request.
5. **Done.** Issue trackers, after 2 and 3 (`docs/spec/04-connectors.md`, `docs/decisions/0090-issue-tracker-flows.md`): the tracker, merge method and target branch per project from the overview's header; the issue stored with the worktree; new worktree from an issue, from a panel row or by id in the palette, with the branch from the template or a model; `@issue` in the composer and a button that sends the issue to the active chat; the `Closes` line in a generated change request. GitHub and GitLab issues: the overview panel and the worktree's issue panel with comment, close and reopen, assign and edit.
6. **Done.** Jira, after 5 (`docs/decisions/0091-jira-panels.md`): project keys, parent and JQL; the overview panel as a list, then as a board grouping the results by status, with assignee, type and sprint filters; the worktree's ticket panel with the description read-only, comment, transitions and assign; the title prefix in a generated change request.
7. **Done.** Worktree switcher, ahead of the exit check (`docs/decisions/0113-worktree-switcher.md`): each state's reason and start sent with the states, and the last opening of each worktree stored; Switch worktree and Switch project in one overlay with number keys and a hidden filter; the header's path as a button, the rail badge, the footer's waiting count and a folded project's badge.
8. **Done.** Context menus (`docs/spec/01-ui-layout-theming.md`): the `menus` contribution point in plugin-api, contracts and core; one menu for the window that views give elements with an attachment; menus on files and folders, changes, commits, editor tabs, the editor and its markdown read view, chat messages, the terminal, review findings, and projects and worktrees in the left menu; Ctrl . to open one; copying and showing a file in the file manager through Electron main.
9. **Done.** New issue, after 5, 6 and 8 (`docs/spec/04-connectors.md`, `docs/spec/05-agents-chat.md`, `docs/decisions/0118-new-issue.md`), in seven pull requests: the decision, specs and board (done); `create`, `search` and the create fields in contracts, with GitHub, GitLab, Jira (markdown to Atlassian Document Format) and the fake connector, tried on the demo project (done); the issue one-shot, issue templates, the draft and remembered fields per project, and the settings in core (done); the form, with the palette command and the issue panels' `+` (done); New issue from selection and the failed check's New issue (done); `issue_search` and `issue_draft` on the `yaa` MCP server, with the draft card and its Needs attention (done); each screen of `docs/design/mockups/NewIssue.png` checked in the running app with the fake connector and fake agent, and the board brought in line with what was built (done).
10. **Done.** Subscription limits (`docs/spec/08-usage-cost.md`): `quota` for providers in the plugin API, contracts and core, read for Claude Code and Antigravity locally and over SSH and kept per provider and machine; the footer chip that follows the active chat, with every subscription in its card; the composer's strip from 80% used.
11. **Done.** Exit check, after all the others: the exit below was tried by hand in the app. The smoke test opens the overview on the demo project; it does not yet create a change request and see its checks finish.

Exit: start a worktree from a Jira ticket, open a PR on GitHub and an MR on GitLab, see their CI state, and see the worktree's tokens and agent time in the overview after it is removed.

## M5: reviews, workflows and notifications
Reviews with an agent come first (`docs/spec/14-review.md`, `docs/decisions/0092-reviews-with-an-agent.md`), then notifications, then workflows, which are built as the Workflows track below (`docs/spec/10-workflows.md`, `docs/decisions/0133-workflows.md`). The "review a PR" workflow starts a review with a step instead of a prompt of its own.

Notifications are built (`docs/decisions/0126-os-notifications.md`); a workflow run waiting on the user and the Notify step join them in W1.

Reviews are built, including agent tools, the Review panel and report, publishing, incremental re-review, fix verification and second opinions. See `docs/spec/14-review.md` for the features. The smoke test covers reviewing a branch, opening the report, fixing and verifying findings, reviewing a request from the overview, dismissing, asking and publishing to the fake connector.

Exit: review a pull request from the overview with an agent against its issue, go through its findings in the panel and the editor, have the agent fix one, and publish a review with two inline comments; then the "review a PR" example workflow runs from a manual trigger and survives an app restart while waiting for approval.

## M6: polish and packaging
yaa's light theme, following the operating system and user themes, first-run doctor, project and worktree settings layers, the URL scheme handler, and the licence allow-list in CI. Flash jump (`docs/spec/01-ui-layout-theming.md`, `docs/decisions/0117-flash-jump.md`) is done, brought forward at the user's request.

1. **Done.** The doctor and its first run (`docs/spec/11-platform-services.md`, First run and environment check); following the system's light or dark mode, themes from the app's folder, a project's `.yaa/themes` and the `themes` contribution point (`docs/spec/01-ui-layout-theming.md`, Theming); the licence allow-list in `check:static`.
2. **Done.** After a design round with the user (`docs/decisions/0134-settings-layers.md`, `0135-yaa-links.md`): yaa Light; the project and worktree settings layers, kept in yaa's config folder, with the Settings screen's scopes, layer tags and Details panel; yaa links for notifications, plugins' notifications and the `yaa-open://` scheme (`docs/spec/11-platform-services.md`).
3. **Done.** At the user's request: unsigned macOS (Apple silicon) and Windows (x64) packages in the same releases, built and smoke tested on GitHub's runners for those systems, with what differs per system kept to a few modules (`docs/spec/12-stack-packaging.md`, Platform differences; `docs/decisions/0059-packages-and-releases.md`). Not yet tried on a real Mac or Windows machine beyond CI: the first start past Gatekeeper and SmartScreen, a Windows update, and agents, setup commands and terminals in daily use.

Exit: the AppImage starts on Wayland and X11 on a recent Ubuntu, and the doctor reports every missing tool.

## SSH projects
Projects on a host reached over SSH (`docs/spec/02-worktrees.md`, SSH projects; `docs/decisions/0119-ssh-projects.md`), brought forward at the user's request (issue 267) and built beside the milestones above.

Build order, one pull request each:
1. The machine interface in core with the local machine behind it: git, files, search, watching, terminals, steps and agent processes take a machine. A refactor with no behaviour change.
2. The SSH host and its connection state; adding, listing, reconnecting and removing an SSH project; git on it.
3. Files, search and watching on the host.
4. Terminals and setup and teardown steps on the host.
5. Forward port.
6. Agents and agent tools on the host.
7. Agent provider programs on the host, through `plugin-api`.

Exit: a repository on an SSH host is added from the palette, shows its changes, opens a terminal and runs an agent turn there, and survives a dropped connection with a reason and a reconnect.

## Yap
The mascot (`docs/spec/15-yap.md`; `docs/decisions/0123-yap-and-scenes.md`), built beside the milestones at the user's request.

Build order, one pull request each:
1. Scenes and game keys in the plugin API; the `mascot` plugin with the Drop, the dino and the viking, shown and hidden from the leader menu and the palette, played with a double jump and an eight-way dash, picked up and thrown.
2. Settings for size, glow and activity; a scarf for the dino and the viking, and a new look for both; a speech bubble kept inside the window and on screen long enough to read.
3. A wall slide and wall jump at the window's sides; Yap's games over the whole window, with a menu, all-time top-ten boards, music and sounds; the wall-jump tower (`docs/decisions/0124-yap-games.md`).
4. A slam down from the air or through a panel, with an impact per form; a special move per form (the drop's curl whip, the viking's axe throw, the dino's charge); switching forms while played; idle animations per form, and a nap; a portrait and hearts while Yap is played: a hard throw or a splat costs a heart, and at none Yap faints and comes back as the drop.
5. Drip, a dark cave the drop falls through; the slam and the special moves in the games.
6. The games' menu with a tab per form, its games and a live portrait, and a hall of fame across the games.
7. Decorations on the panels while Yap is played, themed by form, growing out from Yap when taken or when it changes form.
8. Asshole mode, at the user's request: antics on Yap's own time (a beer, a cigarette, a snack, a motorbike, a street organ, grabbing the app's icons and labels, roasts), the mess they leave, their sounds with a Sounds setting of its own, and props for scenes (`docs/decisions/0128-yap-asshole-mode.md`); Yap reading the chat on its own time, and many more lines. Then 32 more antics, over the top: stunts with the page's icons and labels, developer jokes, gross ones, guises from a boombox to a tow truck, and ones aimed at the person at the screen.
9. At the user's request, a playground while Yap is played (`docs/decisions/0129-yap-playground.md`): ground on the floor themed by form, Yap squeezing under the window's top onto the top panels, lifts placed where a jump does not reach, bugs in seven kinds to squash or strike, which bite, four of them from code, a trampoline and gems now and then, a score with timed combos, levels and a kept best, and an arcade game over.
10. At the user's request, Warp, a game any form plays (`docs/decisions/0130-yap-warp.md`): a hoverboard ride down a tunnel drawn by a WebGL shader, in four zones, with hazards, ring chains, a warp meter and hyperspace.
11. An app-wide event feed for scenes, and Yap reacting to yaa's events with moods and lines.
12. Lines generated by a cheap model (`docs/decisions/0061-generated-text.md`).
13. More games, one or more per form.
14. Landscapes behind Yap while it is played.

Exit: Yap is shown, played and hidden from the keyboard alone, reacts to a commit and a failed check, and a minigame keeps its best score across restarts.

## Workflows
Workflows and the software factory (`docs/spec/10-workflows.md`, `docs/decisions/0133-workflows.md`), M5's remaining part, built as a track at the user's request, all of it before K4.

Build order, one pull request per slice:
1. **Done.** W0: the docs: the spec, the decision, this track, the UI rules and the mockup board.
2. **Done.** W1: the first workflow whole. The workflow schema in `contracts`; the engine in core with the run log, replay and Interrupted steps; the steps `worktree.create`, `agent.prompt` with structured output through `workflow_output`, `agent.review`, `shell`, `git`, `change.create`, `change.waitChecks`, `ask`, `approve`, `notify`, `if` and `repeat`; run states feeding worktree states; one chat per agent per run through the prompt queue; starting a run from the picker and from context menus; the Workflows panel on the overview, the Run panel and the stage in the left menu; the Workflows section with Inbox, Runs and the list, and a read-only graph; Pause after step, Take over, Resume, Retry step, Mark done and Cancel; the `workflow_*` MCP tools but `workflow_run`; app workflows; the Pick up an issue and Review a PR templates; the demo project gets a workflow.
3. **Done.** W2: triggers (schedule, interval, event, and the `issue.assigned` sensor) with arming per project and limits with Queued runs, the event bus in core with worktree, change request, checks, issue and knowledge events, the Triggers page and arming on a workflow's page, the guardrails, the `issue.*`, `kb.*` and `workflow.run` steps, the trackers' `comment`, `move` and `assigned`, the `workflow_run` MCP tool, and the Keep the ticket's status template.
4. **Done.** W3: the editor with the canvas, the outline, step settings from the schema, the JSON and Runs tabs, Save and undo, test runs from a step, and Ctrl G drafts by the workflow model.
5. **Done.** W4: `switch`, `forEach`, `parallel` (its next step is the join), `wait` for a time or an event, the `http` step, the number, date, issue, worktree and file Ask fields and Ask timeouts, declared retries, Retry from a step, Skip, Edit and continue, history filters, agent time and tokens per run, picking another agent as a run starts, and Run a workflow… on a change request row.
6. **Done.** W5: plugin step types (`{"type": "plugin", "uses"}`, run in the plugin host, one way out), step views on Asks and the run page, plugin templates, plugins publishing events on the bus for triggers and wait steps, and turning an app workflow off for one project; the hello plugin shows each.

Exit (W1): Pick up an issue runs from an issue's context menu in the demo project with the fake agent: the plan is approved on the overview card, the check loop and the review loop run, the push Ask commits and opens a change request on the fake connector, and the run survives an app restart while it waits on an Ask. Review a PR runs from a manual trigger and survives a restart while waiting, which is M5's workflow exit.

## Knowledge base
A local knowledge base that agents, plugins and later bots search, with a Knowledge section in the left rail (`docs/spec/16-knowledge-base.md`, `docs/decisions/0131-knowledge-base.md`), built beside the milestones at the user's request. Each step is a slice the user can use the day it lands.

Build order, one pull request each unless a step says otherwise. Steps 2, 3, 5 and 6 landed in one pull request, before step 4, so keyword search is usable while the model runtime is built:
1. K0 spike (done, `docs/decisions/0132-kb-spike.md`; the embedding figures move to step 4), half a day, a decision file only: `node:sqlite` in Electron loads sqlite-vec and has FTS5; `llama-server` with Qwen3-Embedding-0.6B on CPU (chunks per second, memory, download size); pdf.js text with positions in the KB process on real PDFs.
2. K1 (done): `@yaa/kb` with storage, the job queue and the API; the KB process under core's supervisor with its protocol in `contracts`; the demo project's documents and facts (`apps/desktop/demo/`).
3. K1 (done): extractors for Markdown, text, HTML and PDF with a text layer; structure-aware chunking; folder sources in Once and Watch; keyword search.
4. K1 (done, apart from measuring embedding throughput, memory and search latency on a real machine, since the model cannot be downloaded where it was built): the model runtime with downloads from pinned revisions; embeddings; hybrid search with citations.
5. K1 (done, apart from checking pinned facts with each real provider, which waits for them to run on a host): spaces (Personal, Work, one per project), grants, facts with the inbox; `kb_search`, `kb_get` and `kb_remember` on the `yaa` MCP server; pinned facts checked per provider.
6. K1 (done): a mockup of the Knowledge section, then the section at a basic level: search, facts and the inbox, spaces with their documents, a document's content and details, adding a folder or dropping files, delete, and Activity.
7. K2: local OCR of scanned pages and images through llama-server, the candidates pinned and a bake-off script (done); running the bake-off on English, Dutch and French pages and setting the default; agent OCR in spaces that allow agents (done); enrichment by rules and by an opt-in local summary model: title, summary, date and language (done); space settings for the OCR and summary engines and the tag vocabulary, with tags by rules and by the model (done); agent enrichment and tags a model suggests (done); filters by kind, language, tag, date and source in search and a space's list (done); the reranker (done); the rest of the Knowledge section: Models, privacy and expiry in space settings, the score toggle, passages and history tabs, the original beside the text and a virtual list (done); a context menu on documents, with context menus for sections in the plugin API (done).
8. K3 (done in one pull request, apart from the `kb.ingest` and `kb.search` workflow steps, which land in W2): the plugin API's `kb` namespace with access asks in the inbox, plugin spaces, and contribution points for sources, extractors and OCR engines, which the hello plugin shows; issues and change requests as sources, kept in sync; `kb.*` events.
9. K4 (built in one pull request, waiting on a real tenant and mail server): core as a headless background service with the keyring in core (`docs/decisions/0018-core-transport-messageport.md`, `docs/decisions/0088-os-keyring.md`); the `yaa-kb` CLI and `yaa-kb mcp`; messages connectors, Microsoft 365 (device sign-in, Teams channels, the Outlook inbox) and IMAP mail, as knowledge sources; bots with the untrusted-input rule and the Bots page. Waiting: signing in to a real Microsoft 365 tenant, with and without admin consent, and reading a real IMAP mailbox; the socket relay's throughput on a long event burst; start at login from a packaged app.

10. Overhaul after using K1 to K4 (one pull request): the user's own spaces with one Who reads it choice; tags with their origin, no rule tags and suggestions only when asked for; source filters with a preview, stopping a source with or without its documents; space tabs (Overview, Documents, Sources, Settings) with search inside a space, bulk actions, a preview pane and originals opened in the system's app; Activity by batch with each file's stages, pause and retry; recall cards and numbered citations in the chat. Not yet: an Ask box in the Knowledge section that asks chosen spaces a question without a project.
11. Redesign of a space after using the overhaul (one pull request): a space as one screen, its table of documents in pages of 50 beside a viewer (PDF with pdf.js, images, Markdown, code, issues, find, reading mode) and Details; the space's home; Upload and Add source; sources, Uploads and Facts under the space in the drawer; each place a step of navigation history (`docs/design/mockups/KnowledgeSpaces.png`).
12. Proton Drive folders as sources (one pull request): the files connector category and the `proton-drive` plugin over Proton's CLI; a drive's folder as a folder source; After ingest Keep, Move or Trash with Unchanged for, on local folders too (Move only); Markdown front matter as title, tags, date and properties. Waiting: the CLI against a real Proton account (sign-in, list, download, move, trash), and Obsidian's Proton Drive Sync plugin moving or removing a note in the vault when yaa moves or trashes it on the drive. Not yet: After ingest for IMAP mail.
Exit (K1): a folder of the user's documents ingests in the background without slowing the app; search answers at p95 under 150 ms; a pinned fact and a document reach an agent in a worktree, which answers citing the document and page.

## Later
Plugin API review, freeze as `1.0` and manifest version checks at `1.0.0` (`docs/decisions/0114-plugin-api-unstable-until-1-0.md`); the Hermes provider; the CLI-versus-native chat toggle, which depends on resume support confirmed in M0; the vim layer; search across transcripts, annotations and runs; VS Code theme import.

## Deliberately out of scope
arm64, plugin marketplace, accessibility work, cost budgets (`docs/decisions/0003-v1-scope.md`); team-sharing features (`docs/decisions/0012-no-team-sharing.md`); Jira Data Center and GitHub Projects (`docs/decisions/0084-connectors-and-issue-trackers.md`).
