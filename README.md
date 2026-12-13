<p align="center"><img src="docs/design/brand/banner.png" alt="yaa: the agent workspace you set up your way" width="100%"></p>

<p align="center">
  <a href="https://github.com/tebben/yaa/actions/workflows/check.yml"><img src="https://github.com/tebben/yaa/actions/workflows/check.yml/badge.svg?branch=main" alt="Check status"></a>
  <a href="https://github.com/tebben/yaa/releases/latest"><img src="https://img.shields.io/github/v/release/tebben/yaa" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Linux%20%7C%20macOS%20%7C%20Windows-blue" alt="Platform: Linux, macOS and Windows">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/tebben/yaa" alt="MIT licence"></a>
</p>

yaa is a keyboard-first desktop app for running coding agents side by side, each in its own git worktree. It drives the agent CLIs you already use (Claude Code, GitHub Copilot CLI, Antigravity CLI and Pi) and keeps the editor, git, review, terminals, issues and pull requests in one window. Everything runs on your machine: no hosted service, no telemetry, no paid tier.

![A worktree in yaa: files and git changes, a staged diff, a terminal and a chat in which the agent edits a file and asks a question](docs/screenshot.png)

## Features

- **Parallel worktrees.** One task per worktree, each with its own branch, chats, tabs and terminals. Agents keep working when you switch away, and a desktop notification or `Alt A` takes you to the next one waiting on you.
- **Your agents, one chat.** Queue follow-ups, steer a running turn, answer agent questions from the keyboard, and switch model, effort, permission mode, MCP servers and skills per chat.
- **Code and git.** Editor with vim keys, file tree, ripgrep search, terminals, staging, stashes, the commit graph, three-way merges and generated commit messages.
- **Review with an agent.** Annotate diffs and send them to the chat, or run a structured review of a branch or pull request, get a second opinion from another model, and publish the comments you pick.
- **Issues and pull requests.** GitHub, GitLab and Jira: start a worktree from a ticket, open a pull request, watch CI per job, send a failed job to the agent and merge.
- **Workflows.** Chain agent, git and pull request steps into runs that survive a restart: pick up an issue, plan, build, review, push, open the PR and fix red CI. Start them by hand, on a schedule or on an event, and edit them on a canvas.
- **Knowledge base.** Local, searchable spaces of documents, notes, issues and facts that agents query over MCP with citations. Hybrid search, optional local models for OCR and summaries, and bots that answer from it. Also usable without yaa as `yaa-kb`.
- **Projects over SSH.** Git, files, terminals and agents run on the remote host.
- **Set it up your way.** Named views of panels, 14 built-in themes (light and dark) plus your own, settings per app, project or worktree, and plugins in TypeScript and Svelte that an agent inside yaa can write for you.
- **Yap.** A pixel-art mascot you can pick up, play and race through its own minigames, when you need a break.
- **Keyboard first.** Every action is a command: `Ctrl Shift P` for the palette, `Space` for the which-key menu, `S` to jump to anything on screen. See [all keys](docs/keyboard.md).

<p>
  <img src="docs/screenshot-workflow.png" alt="The Pick up an issue workflow in the editor: its steps as an outline and as a graph, from creating the worktree to fixing CI" width="49%">
  <img src="docs/screenshot-knowledge.png" alt="A knowledge base search for deploy: a pinned fact and passages from a handbook, a change freeze note and a Dutch onboarding page" width="49%">
</p>

`main` is ahead of the [latest release](https://github.com/tebben/yaa/releases/latest): workflows, the knowledge base, the settings redesign and yaa Light ship in the next one.

## Install

Linux x86-64 with glibc 2.35 or newer (Ubuntu 22.04+, Fedora, Arch), macOS on Apple silicon, or Windows x86-64. You need `git` and a signed-in agent CLI.

```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.AppImage
chmod +x yaa-linux-x86_64.AppImage && ./yaa-linux-x86_64.AppImage
```

There is also a [`.deb`](https://github.com/tebben/yaa/releases/latest/download/yaa-linux-amd64.deb) and an [`.rpm`](https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.rpm), a [macOS disk image](https://github.com/tebben/yaa/releases/latest/download/yaa-macos-arm64.dmg) and a [Windows installer](https://github.com/tebben/yaa/releases/latest/download/yaa-windows-x64.exe). The macOS and Windows builds are not signed, so the system warns on first start. yaa updates itself, except on macOS, where it tells you a release is out. [docs/install.md](docs/install.md) covers the warnings, launchers, sandboxing, verifying downloads and where yaa keeps its data.

## Status

yaa is pre-1.0 and is built with yaa. Expect rough edges and breaking changes; the plugin API is unstable until 1.0.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the build and check commands. The design, specs and coding rules start at [docs/README.md](docs/README.md).

## Licence

[MIT](LICENSE)
