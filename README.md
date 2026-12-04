<p align="center"><img src="docs/design/brand/banner.png" alt="yaa: parallel coding agents in git worktrees" width="100%"></p>

# yaa

Parallel coding agents in git worktrees. A worktree-first, keyboard-first agentic IDE for desktop (Linux x64 first). The name stands for "yet another ADE". There are many like it, but this one is mine.

Run many agents in parallel git worktrees, see which need attention, review diffs with annotations, and automate flows from issues to PRs, with a full IDE feel (editor, files, terminal) instead of a chat wrapper.

## What it does
Each task gets its own git worktree with its own branch, agent chats, editor tabs and terminals. Agents in other worktrees keep running while you work in one.

- Creating a worktree can copy files such as `.env` into it and run setup commands. Each worktree gets an index that your project can use to offset dev server ports.
- The left menu shows which worktrees are running, waiting for an answer or failed, and one key jumps to the next one that needs attention.
- You review the changes, comment on lines and send the comments to the agent, then stage and commit in the same window.

## How it differs
- yaa has no agent of its own. It runs the Claude Code, Copilot CLI or Antigravity CLI you already use over the Agent Client Protocol and shows them in the same chat.
- The worktree is the unit of work. An editor or a chat app usually starts from one folder or one conversation.
- You can do everything from the keyboard, in views you lay out yourself: grids of panels, one for each way you work, shown with Alt and a number.
- Panels such as chat, editor, git and terminal are plugins. The plugin API is unstable until M6 in `docs/plan.md`.
- It runs on your machine. There is no hosted yaa service.

## Status
Pre-release, in M3 of `docs/plan.md`: worktrees, agent chats with Claude Code, Copilot CLI and Antigravity CLI, files, editor, terminal, git panel, diff annotations and text search work. Expect rough edges and changes between versions. Spec and design are in `docs/`; start with `docs/README.md`.

## Install
yaa runs on x86-64 Linux with glibc 2.35 or later (Ubuntu 22.04 or newer, and current Fedora and Arch). Each [release](https://github.com/tebben/yaa/releases/latest) has an AppImage, a deb and an rpm.

You also need `git`, and the agent you want to use: [Claude Code](https://code.claude.com/docs) (`claude`), GitHub Copilot CLI (`copilot`) or Antigravity CLI (`agy`), signed in. Claude chats need `npm` too: the first one downloads the Claude Code adapter, which yaa may not ship.

### AppImage (any distribution)
```sh
mkdir -p ~/Applications && cd ~/Applications
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.AppImage
chmod +x yaa-linux-x86_64.AppImage
./yaa-linux-x86_64.AppImage
```
Keep it in a folder you can write to, so it can update itself. To have it in your application launcher, use [AppImageLauncher](https://github.com/TheAssassin/AppImageLauncher) ("Integrate and run") or [Gear Lever](https://github.com/mijorus/gearlever), or save this as `~/.local/share/applications/yaa.desktop` with your own path:
```ini
[Desktop Entry]
Type=Application
Name=yaa
Exec=/home/you/Applications/yaa-linux-x86_64.AppImage %U
Categories=Development;
StartupWMClass=yaa
```
On a system that blocks unprivileged user namespaces, such as stock Ubuntu 24.04, the AppImage runs without Chromium's sandbox. The deb keeps the sandbox on.

### Debian and Ubuntu
```sh
curl -LO https://github.com/tebben/yaa/releases/latest/download/yaa-linux-amd64.deb
sudo apt install ./yaa-linux-amd64.deb
```

### Fedora
```sh
sudo dnf install https://github.com/tebben/yaa/releases/latest/download/yaa-linux-x86_64.rpm
```

### Updates
yaa looks for a new release after it starts and every four hours, and downloads it. The footer then offers "Restart to update"; an AppImage also updates when you quit. A deb or rpm asks for your password. Turn the checks off in Settings, Updates, or check yourself with the "Check for updates" command.

### Check a download
Releases are not signed. Each lists SHA-256 checksums in `SHA256SUMS`, and GitHub holds a record that its workflow built each file:
```sh
gh attestation verify yaa-linux-x86_64.AppImage --repo tebben/yaa
```

### Where yaa keeps things
Settings, the database and logs are in `~/.config/yaa`; worktrees and the Claude Code adapter are in `~/.local/share/yaa`. Removing the app leaves both.

## Stack
Electron, Svelte 5, Bits UI, Tailwind, Monaco, a TypeScript backend process behind a typed protocol, agents via ACP (Copilot CLI, Claude Code, Pi, Hermes).

## Develop
Requires Node 24 and pnpm (version pinned in `package.json`).

```sh
pnpm install
pnpm run dev        # the app in dev mode, with hot reload (the first run downloads Electron)
pnpm run app        # drive a running dev app: screenshot, evaluate, press keys
pnpm run check      # lint, typecheck, boundaries, docs, tests of changed packages
pnpm run check:all  # everything, as CI runs it on main
```

Install the pre-push hook with `git config --local core.hooksPath .githooks`.
This replaces any existing hooks path. The hook requires a clean checkout and
tests the checked-out commit before pushing. Linux needs `xvfb-run`, Xvfb and
`xauth`. CI still runs independently.

Each worktree's dev app keeps its own data. The first start fills it with a demo
project: a made-up repository with a remote, a few worktrees, changes, a stash
and a merge stopped on conflicts. `pnpm run dev --fresh` removes that worktree's
dev data and makes the demo again; close its dev app first.

`pnpm run package:linux` builds the Linux packages.

## Docs
`docs/README.md` is the index.

## Licence
MIT, see `LICENSE`.
