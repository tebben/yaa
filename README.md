<p align="center"><img src="docs/design/brand/banner.png" alt="yaa: the coding agent IDE you set up your way" width="100%"></p>

<p align="center">
  <a href="https://github.com/tebben/yaa/actions/workflows/check.yml"><img src="https://github.com/tebben/yaa/actions/workflows/check.yml/badge.svg?branch=main" alt="Check status"></a>
  <a href="https://github.com/tebben/yaa/releases/latest"><img src="https://img.shields.io/github/v/release/tebben/yaa" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Linux%20x64-blue" alt="Platform: Linux x64">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/tebben/yaa" alt="MIT licence"></a>
</p>

An ADE (agentic development environment) is a desktop app where you direct coding agents and check their work. yaa is one built like a keyboard-centric IDE, so you can hand off as much as you like and still read, edit and review the code yourself.

![A worktree in yaa with its files and git changes, a staged diff, a terminal and a chat in which the agent has changed a file and asks a question](docs/screenshot.png)

## Why another one
Other ADEs often left me missing something: good keyboard navigation, issue trackers, enough git and editor to review code properly, or room to change how the app works. Some add paid features, collect telemetry or insist on one way of working.

Agent CLIs are good at running agents. Around them you still need an editor, git, an issue tracker and something to keep parallel work apart, and a chat is easier to read and use in a real interface than in a terminal. yaa puts those in one window.

## What you get
- **Worktrees first.** Each task has its own branch, chats, editor tabs and terminals. Agents keep working while you are elsewhere, and one key takes you to the next one that needs you.
- **Your agents.** Claude Code, GitHub Copilot CLI and Antigravity CLI, in one chat interface, will add more.
- **Artifacts.** Reports, mockups, charts, slide decks, diagrams and PDFs an agent makes show up in the chat and open in the editor, instead of as a path in `/tmp`. Pages run offline in a sandbox, and each new version replaces the old one in its tab.
- **Issues and pull requests.** GitHub, GitLab and Jira Cloud. Start a worktree from a ticket, follow the checks and merge.
- **Code tools.** Monaco editor with optional vim keys, terminal, git panel and commit graph, conflict resolution, and text search with ripgrep.
- **Review.** Comment on lines and send the comments to the agent, or let an agent review a branch and publish the findings you agree with.
- **Keyboard.** A command palette and a which-key style leader menu.
- **Your layout.** Create views, arrange panels into views, such as one for code, one for git and one for review. Pick a theme and change the keys.
- **Project overview.** Worktrees, issues, pull requests, tokens and agent time.
- **Plugins.** The panels, agents and connectors are plugins. You can write your own, or ask an agent to: yaa gives it MCP tools to scaffold, check and debug a plugin, which reloads as it changes.

## Status
yaa is far from finished. I already use it myself and prefer it over the alternatives I tried, but expect rough edges and breaking changes. In particular:

- Keyboard navigation is not yet as good as it should be.
- The plugin API is unstable.
- Workflows (chains of agent, git and pull request steps) are planned, not built.
- The latest release can be behind what this page describes.

## Install
yaa runs on x86-64 Linux. Get the AppImage, deb or rpm from the [latest release](https://github.com/tebben/yaa/releases/latest):

```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.AppImage
chmod +x yaa-linux-x86_64.AppImage
./yaa-linux-x86_64.AppImage
```

You also need `git` and at least one supported agent, signed in. [Installing yaa](docs/install.md) covers the other packages, requirements, updates and verifying a download.

## Develop
Requires Node 24 and pnpm (version pinned in `package.json`).

```sh
pnpm install
pnpm run dev        # dev mode with hot reload and a demo project
pnpm run check      # lint, types, boundaries, docs and tests of changed packages
pnpm run check:all  # everything, as CI runs it on main
```

Install the pre-push hook with `git config --local core.hooksPath .githooks`. This replaces any existing hooks path. The hook requires a clean checkout and tests the commit you push. On Linux it needs `xvfb-run`, Xvfb and `xauth`.

Each worktree's dev app keeps its own data. `pnpm run dev --fresh` recreates the demo project; close that dev app first. `pnpm run app` drives a running dev app, and `pnpm run package:linux` builds the packages.

The design and spec are in [docs](docs/README.md). yaa is built with Electron, Svelte 5 and TypeScript, and talks to agents over the [Agent Client Protocol](https://agentclientprotocol.com).

## Licence
[MIT](LICENSE)
