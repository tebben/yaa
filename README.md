<p align="center"><img src="docs/design/brand/banner.png" alt="yaa: the agent workspace you set up your way" width="100%"></p>

<p align="center">
  <a href="https://github.com/tebben/yaa/actions/workflows/check.yml"><img src="https://github.com/tebben/yaa/actions/workflows/check.yml/badge.svg?branch=main" alt="Check status"></a>
  <a href="https://github.com/tebben/yaa/releases/latest"><img src="https://img.shields.io/github/v/release/tebben/yaa" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Linux%20x64-blue" alt="Platform: Linux x64">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/tebben/yaa" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="#install">Install</a> &middot;
  <a href="#parallel-worktrees-and-agents">Worktrees and agents</a> &middot;
  <a href="#code-git-review-and-artifacts">Review and artifacts</a> &middot;
  <a href="#set-it-up-your-way">Plugins</a> &middot;
  <a href="#keyboard">Keyboard</a> &middot;
  <a href="#develop">Develop</a> &middot;
  <a href="docs/README.md">Docs</a>
</p>

yaa is a local, keyboard-first agent workspace for your desktop. It runs coding agents in parallel git worktrees, drives the agent CLIs you already use over the [Agent Client Protocol](https://agentclientprotocol.com) and puts the editor, git tools, code review, terminals, issue trackers and pull requests in one window. It runs on your machine with no hosted service, no telemetry and no paid tier.

![A worktree in yaa with its files and git changes, a staged diff, a terminal and a chat in which the agent has changed a file and asks a question](docs/screenshot.png)

*One worktree in yaa: projects and worktrees on the left, files and git changes beside a staged diff in vim normal mode, an integrated terminal below, and a chat mid-turn with a plan, file edit, permission approval and question stepper.*

## Parallel worktrees and agents

Each task lives in its own git worktree with its own branch, chats, editor tabs, terminals and usage history. Agents keep working in the background when you switch away.

- **Derived attention state.** Core derives each worktree's state from an append-only event log in SQLite: `Needs attention`, `Error`, `Running`, `Unread reply`, `Ready to finish` and `Idle`. Press `Alt A` to jump to the next worktree waiting on you, or `Alt W` to open the switcher with waiting worktrees ranked first.
- **Your agent CLIs in one chat.** Run Claude Code, GitHub Copilot CLI and Antigravity CLI side by side with your existing accounts. While a turn runs you can queue follow-ups, steer into it with `Ctrl Enter`, or answer multi-step agent questions from the keyboard. Each chat also exposes model, thinking effort, permission mode, MCP server and skill controls.
- **Automatic worktree setup and port offsets.** Add `.yaa/worktree.json` to a repository to copy untracked files such as `.env*` and run setup and teardown commands in a terminal. Each worktree gets a stable `YAA_WORKTREE_INDEX` environment variable so parallel dev servers can offset their ports.
- **Archive or delete, and agent handoffs.** Archive a worktree to stop its processes while keeping its folder, branch and chats on disk until you restore or delete it. Deleting says first what goes and what work it loses, and after a merge takes the branch on the remote too. Agents can also create new worktrees with handoff prompts through yaa's built-in MCP server.

## Code, git, review and artifacts

Agent CLIs handle the conversation well, but you still need an editor, git tools and a review loop to inspect and change the code yourself. yaa keeps all of that in the same window.

- **Editor, files, search and terminal.** Edit files in a CodeMirror 6 editor with vim keys on by default, or turn them off in settings. The editor also renders Markdown with Mermaid diagrams and lets you zoom and pan images. Beside it sit a git-aware file tree, ripgrep text search with a live preview, and persistent xterm.js terminals backed by `node-pty`.
- **Git and conflict resolution.** Stage, unstage and discard files or folders, edit the worktree side of unstaged diffs, inspect branch diffs against the merge-base, manage stashes, browse the commit graph and generate commit messages with a model. When a merge or rebase stops on conflicts, open the three-way merge view or send the conflicted files to the agent to resolve.
- **Agent-assisted code review.** Add inline annotations on any diff or file and send them to the active chat. You can also run a structured review of your own branch or someone else's pull request against its issue, spec and repository rules. The agent writes findings across Spec, Standards and Correctness with reproducible evidence, then fixes and verifies them on request. You can run a second opinion on another agent or model, bring in reviewer comments from the host, and publish only the comments you select to GitHub or GitLab.
- **Sandboxed artifacts.** When an agent creates an HTML mockup, report, chart, slide deck, Mermaid diagram, SVG or PDF, it publishes the file through yaa's MCP server instead of printing a path in `/tmp`. Core stores a versioned copy, shows a card in the chat and opens it in an editor tab where newer versions replace older ones. HTML pages run offline in a sandboxed iframe on their own origin with no network access.

## Issues, pull requests and project overview

Connect GitHub (`gh`), GitLab (`glab`) and Jira Cloud to keep tickets, pull and merge requests and CI checks beside the code.

- **Start from a ticket.** Open a new worktree directly from a GitHub issue, GitLab issue or Jira ticket, including from a Jira status board in the project overview. Attach the ticket in chat with `@issue`, and let a model generate branch names, titles and descriptions linked back to the issue.
- **Follow checks and merge.** Create pull and merge requests from the worktree, watch per-job CI status, send a failed job's log straight to the agent to fix, and merge with your project's configured method. Merging marks the worktree ready to finish.
- **Project overview.** Select a project to open its own dock grid of project panels: open, archived and removed worktrees, token usage and agent time with API-rate cost estimates, issues, open pull and merge requests and the full repository commit graph.

## Set it up your way

- **Named views.** Arrange panels into named views per project, such as Code, Review and Agent, and switch between them with `Alt 1` to `9` or `Alt 0` for the previous view. Drag, split, tab, resize, or lift supported panels full screen with `Ctrl Shift F`.
- **Themes.** Pick from 13 built-in themes: yaa, Ayu Dark, Tokyo Night, Catppuccin Latte, Frappé, Macchiato and Mocha, Rosé Pine, Gruvbox Dark, Kanagawa Wave, Kanagawa Dragon, Everforest Dark and One Dark Pro.
- **Plugins, written by you or an agent.** Built-in panels, agent providers and connectors all run on the same public [plugin API](docs/spec/03-plugins.md). Write plugins in TypeScript and Svelte, or ask an agent inside yaa to build one. yaa's MCP server gives agents tools to scaffold a plugin, read the API reference, validate builds and tail logs while the plugin reloads.

## Keyboard

Everything works from the keyboard. Every action is a command, so you can run it from the palette or the leader menu even when it has no key of its own. Rebind any key in `keybindings.json`. Single-letter keys such as `S`, `J` and `Space` work where you are not typing; press `Escape` to leave a text field first.

| To | Press |
| --- | --- |
| Run any command | `Ctrl Shift P` opens the command palette |
| Walk a which-key menu | `Space`, or `Alt Space` in an editor or terminal, then letters, such as `Space W N` for a new worktree |
| Jump to anything on screen | `S`, type a few letters of it, then the label beside it. Like flash.nvim, it reaches text, tabs, rows, buttons, fields, the editor and the terminal, and focuses or puts the cursor there without clicking. |
| Move between panels | `Ctrl H`, `J`, `K`, `L` |
| Move in a list or panel | `J` and `K` or the arrows, `H` and `L` across, `G G` and `Shift G` for first and last, `Ctrl D` and `Ctrl U` for half a page |
| Switch tabs in a panel | `Shift H` and `Shift L` |
| Go back and forward | `Ctrl O` and `Ctrl I`, or the mouse's back and forward buttons |
| Switch worktree | `Alt W` opens the switcher, waiting worktrees first; `Alt J` and `Alt K` step through them; `Alt A` goes to the next one that needs you |
| New worktree | `Ctrl Shift N` |
| Switch project | `Space P P` |
| Switch view | `Alt 1` to `9`, `Alt 0` for the previous one |
| Add a panel beside this one | `Alt Shift H`, `J`, `K`, `L` |
| Resize, full screen, close a panel | `Ctrl Shift H`, `J`, `K`, `L`; `Ctrl Shift F`; `Ctrl W` |
| Open a file, search in files | `Ctrl P`; `Ctrl Shift S` |
| Go to the terminal | ``Ctrl ` `` |
| Toggle the left menu, open settings | `Ctrl B`; `Ctrl ,` |
| Open the context menu | `Ctrl .` |

## Supported tools

| Area | Support |
| --- | --- |
| Agents (ACP) | Claude Code (`claude`), GitHub Copilot CLI (`copilot`), Antigravity CLI (`agy`), Pi (`pi`); Hermes planned |
| Source control | GitHub (`gh`), GitLab (`glab`) |
| Issue trackers | GitHub Issues, GitLab Issues, Jira Cloud |
| Platform | Linux x86-64 with glibc 2.35 or newer as AppImage, `.deb` and `.rpm` |

## Architecture

yaa is built with Electron, Svelte 5 and TypeScript, with process isolation across three runtimes. See [docs/spec/00-overview.md](docs/spec/00-overview.md) for the full design.

- The renderer is a sandboxed Svelte client with `contextIsolation` enabled, `nodeIntegration` disabled and a strict CSP, and holds no business state.
- Core runs in an Electron `utilityProcess` over a private `MessagePort` with no open network port. It owns SQLite, per-repository git queues, PTYs and every ACP agent process.
- Backend plugin code runs in a separate plugin host `utilityProcess`, so a crashing plugin leaves running agents and terminals untouched.

## Status

yaa is used to build yaa itself, but it is pre-1.0. Expect rough edges and breaking changes.

- The plugin API is unstable until v1.0.0 
- Workflows are planned for M5 and not built yet. They will chain agent, git and pull request steps with manual, event and sensor triggers.
- The latest packaged release may be behind `main`.

## Install

yaa runs on x86-64 Linux with glibc 2.35 or newer, such as Ubuntu 22.04 or newer, Fedora and Arch. You also need `git` and at least one supported agent CLI signed in. Claude chats also need `npm` on first start to download the open-source Claude Code ACP adapter.

### AppImage

```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.AppImage
chmod +x yaa-linux-x86_64.AppImage
./yaa-linux-x86_64.AppImage
```

### Debian and Ubuntu

```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-amd64.deb
sudo apt install ./yaa-linux-amd64.deb
```

### Fedora

```sh
sudo dnf install https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.rpm
```

yaa checks for updates automatically and offers a restart when a new release is ready. See [docs/install.md](docs/install.md) for desktop launcher integration, sandbox notes, download verification with `SHA256SUMS` and `gh attestation verify`, and where yaa stores its data.

## Develop

Building from source requires Node 24 and the pnpm version pinned in `package.json`.

```sh
pnpm install
pnpm run dev            # dev mode with hot reload and a seeded demo project
pnpm run check          # lint, typecheck, boundaries, docs and tests of changed packages
pnpm run check:all      # full check suite as CI runs it on main
pnpm run package        # build this system's packages (AppImage, deb and rpm on Linux)
```

Each worktree's dev app keeps its own data directory. Run `pnpm run dev --fresh` after closing the dev app to recreate the demo project, or use `pnpm run app` to drive a running dev instance.

Install the pre-push hook with:

```sh
git config --local core.hooksPath .githooks
```

This replaces any existing hooks path, requires a clean checkout, and tests the commit being pushed. On Linux it needs `xvfb-run`, `Xvfb` and `xauth`.

Architecture, specifications and coding rules live in [docs/README.md](docs/README.md).

## Licence

[MIT](LICENSE)
