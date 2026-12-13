# Contributing

Building from source needs Node 24 and the pnpm version pinned in `package.json`.

```sh
pnpm install
pnpm run dev            # dev mode with hot reload and a seeded demo project
pnpm run check          # lint, typecheck, boundaries, docs and tests of changed packages
pnpm run check:all      # the full check suite, as CI runs it on main
pnpm run package        # build this system's packages (AppImage, deb and rpm on Linux)
```

Each worktree's dev app keeps its own data folder. Run `pnpm run dev --fresh` after closing the dev app to make the demo project again, or `pnpm run app` to drive a running dev app.

Install the pre-push hook with:

```sh
git config --local core.hooksPath .githooks
```

This replaces any existing hooks path, needs a clean checkout, and tests the commit being pushed. On Linux it needs `xvfb-run`, `Xvfb` and `xauth`.

## Where to read next

- [docs/README.md](docs/README.md): the specs, design and decisions, and which wins.
- [docs/spec/00-overview.md](docs/spec/00-overview.md): the architecture. The window holds no business state; core owns agents, git, the database and terminals, and plugins run in a separate host process.
- [docs/spec/03-plugins.md](docs/spec/03-plugins.md): the plugin API, which every built-in panel, agent provider and connector uses.
- [AGENTS.md](AGENTS.md) and [docs/rules/](docs/rules/): commands and coding rules, for agents and people alike.
