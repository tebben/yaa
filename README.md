<p align="center"><img src="docs/design/brand/banner.png" alt="yaa: parallel coding agents in git worktrees" width="100%"></p>

# yaa

Parallel coding agents in git worktrees. A worktree-first, keyboard-first agentic IDE for desktop (Linux x64 first). The name stands for "yet another ADE". There are many like it, but this one is mine.

Run many agents in parallel git worktrees, see which need attention, review diffs with annotations, and automate flows from issues to PRs, with a full IDE feel (editor, files, terminal) instead of a chat wrapper.

## What it does
Each task gets its own git worktree with its own branch, agent chats, editor tabs, terminals and panel layout. Agents in other worktrees keep running while you work in one.

- Creating a worktree can copy files such as `.env` into it and run setup commands. Each worktree gets an index that your project can use to offset dev server ports.
- The left menu shows which worktrees are running, waiting for an answer or failed, and one key jumps to the next one that needs attention.
- You review the changes, stage and commit them in the same window.

## How it differs
- yaa has no agent of its own. It runs the Claude Code or Copilot CLI you already use over the Agent Client Protocol and shows both in the same chat.
- The worktree is the unit of work. An editor or a chat app usually starts from one folder or one conversation.
- You can do everything from the keyboard, in a graphical grid of panels that you arrange yourself.
- Panels such as chat, editor, git and terminal are plugins. The plugin API is unstable until M6 in `docs/plan.md`.
- It runs on your machine. There is no hosted yaa service.

## Status
Pre-release, in M3 of `docs/plan.md`: worktrees, agent chats with Claude Code and Copilot CLI, files, editor, terminal, git panel and text search work in dev mode. There is no packaged build yet. Spec and design are in `docs/`; start with `docs/README.md`.

## Stack
Electron, Svelte 5, Bits UI, Tailwind, Monaco, a TypeScript backend process behind a typed protocol, agents via ACP (Copilot CLI, Claude Code, Pi, Hermes).

## Develop
Requires Node 24 and pnpm (version pinned in `package.json`).

```sh
pnpm install
pnpm run dev        # the app in dev mode, with hot reload (the first run downloads Electron)
pnpm run app        # drive a running dev app: screenshot, evaluate, press keys
pnpm run check      # lint, typecheck, boundaries, docs, tests of changed packages
pnpm run check:all  # everything, as CI runs it
```

Install the pre-push hook with `git config --local core.hooksPath .githooks`.
This replaces any existing hooks path. The hook requires a clean checkout and
tests the checked-out commit before pushing. Linux needs `xvfb-run`, Xvfb and
`xauth`. CI still runs independently.

Packaging for Linux arrives in M6.

## Docs
`docs/README.md` is the index.

## Licence
MIT, see `LICENSE`.
