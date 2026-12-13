## Repository layout and module boundaries

Lands in: before M0 (repo foundation).

One monorepo, pnpm with workspaces, strict TypeScript, Biome for lint and format, Vitest for tests. Layout:

```text
apps/
  desktop/        Electron main process and packaging
  web/            Svelte renderer
packages/
  core/           worktrees, git, event bus, plugin manager
  contracts/      shared types, runtime schemas and the core protocol
  commands/       when conditions, the keymap, key names and the palette filter
  syntax/         code highlighting: the TextMate grammars and the colour each token takes
  plugin-api/     the typed API plugins import
  plugin-host/    the plugin host process: runs backend plugin code
  kb/             the knowledge base engine and its process: storage, ingest, search
  plugin-build/   the yaa plugin build: esbuild plus the Svelte compiler
  fake-agent/     the dev-only ACP agent that replays scripted turns
  ui/             design tokens and Bits UI wrappers
plugins/          built-in plugins, one folder each; GitHub, Jira and PR plugins arrive in M4
docs/             architecture notes and rules
AGENTS.md  CONTRIBUTING.md  README.md
```

### Deep modules

The repo adopts Matt Pocock's [setup-ts-deep-modules skill](https://skills.sh/mattpocock/skills/setup-ts-deep-modules). It wires dependency-cruiser into the repo so that:

- a package's public surface is its entry-point files at the package root, and a package can expose several (`index.ts`, `client.ts`, `server.ts`) instead of one giant index;
- everything in subfolders is hidden and cannot be imported from outside;
- tests import only entry points, and dependency cycles are not allowed;
- a `lint:boundaries` script enforces this, and the skill proves the rules work by adding a deliberate violation and checking that the script fails.

The pinned copy lives in `.claude/skills/setup-ts-deep-modules`; the repo owns its rules and adapts its package roots to this layout (`.claude/skills/README.md`). Every workspace package and plugin is a deep module. A plugin exposes only its manifest and entry modules; other plugins use exposed services.

## Svelte structure: thin components

Lands in: before M0 (repo foundation).

A `.svelte` file holds markup, wiring and style hooks; behavior lives in modules beside it. [`.svelte.ts` modules](https://svelte.dev/docs/svelte/svelte-js-files) can use runes but cannot export reassigned state, so they export factories or objects with getters and named methods.

Shape of a feature folder:

```text
worktree-switcher/
  WorktreeSwitcher.svelte        composition root: wires the controller to the parts
  WorktreeList.svelte            presentational part: props in, callbacks out
  WorktreeRow.svelte
  worktree-switcher.svelte.ts    controller: reactive state and actions, a factory
  worktree-order.ts              pure logic: sorting, filtering, mapping
  index.ts                       entry point, the deep-module boundary
```

### Rules

1. Three layers. Pure `.ts` has no runes and is tested without Svelte. `.svelte.ts` controllers own state, derived values and actions, and talk to the typed client. `.svelte` files render and bind.
2. The composition root creates the controller and hands slices to children. Leaf components are presentational and never do IPC.
3. Components never touch the transport (the `MessagePort` to the core) directly; they go through a controller and the typed client from `contracts`.
4. Components use `ui` primitives, never Bits UI directly, and tokens for every color and spacing value.
5. Size trigger: a `.svelte` file over about 150 lines, or a `<script>` block over about 40, is a prompt to split. These numbers are proposals; the check starts as a warning in CI, not a failure.
6. Compose with snippets and `children`. Use context only for app-wide things, not to avoid passing props one level.
7. Extract on the second use, to `ui` or the feature folder. No speculative generalization.

The repo's `setup-svelte-structure` skill produced `docs/rules/svelte.md`, `lint:svelte-size` and dependency-cruiser rules. It proves the boundary checks with deliberate violations; the Svelte rules list what the checks enforce.

## README, CONTRIBUTING.md, AGENTS.md and rules

Lands in: before M0 (repo foundation).

Four kinds of file, each with one job and no overlap.

| File | Audience | Holds | Limit |
| --- | --- | --- | --- |
| `README.md` | people | what it is, a screenshot, one line per feature that ships on main, install, status, where to read next, licence | about 60 lines |
| `CONTRIBUTING.md` | people | build from source, run in dev, the checks, the pre-push hook, package for Linux, where the docs are | one screen |
| `AGENTS.md` | agents | commands, architecture pointers, the rules agents break, links to rules | under 100 lines |
| `docs/rules/*.md` | agents and people | one topic per file, imperative and specific | one screen each |

### AGENTS.md

- [AGENTS.md is read by most major coding agents](https://addyosmani.com/agents/15-agents-md/), so it is the single source; a tool that does not read it gets a one-line pointer file, for example a `CLAUDE.md` that imports it.
- Keep it to what an agent cannot infer from the repo. [Unnecessary requirements make tasks harder, raising reasoning tokens by 14 to 22 percent](https://www.philschmid.de/writing-good-agents), so no vague advice like "write clean code", and no file tours.
- One public guide suggests [under 60 lines and never over 100](https://skills.sh/getsentry/skills/agents-md). We use that as the cap.
- Add a nested `AGENTS.md` only where a subtree differs, such as `plugins/` or `packages/ui`. The closest file to the edited code wins.
- It grows by incident: when an agent makes a repeatable mistake, add a line or a rules link.

The repo's own `AGENTS.md` at the root is the current version; edit it there rather than keeping a skeleton here.

### Rules and conventions

The topic-specific rules and their enforcement live in `docs/rules/typescript.md`, `docs/rules/svelte.md`, `docs/rules/plugins.md`, `docs/rules/testing.md`, `docs/rules/docs.md` and `docs/rules/commits.md`. Make small commits and run `check` before finishing. Rules agents tend to bend are enforced by checks where possible.

`check:docs` fails when a spec `##` section has no `Lands in:` line, a `docs/` path mentioned in a doc does not exist, a spec file is missing from the index in `docs/README.md`, or two decision files share a number.

## Testing strategy: lean on purpose

Lands in: before M0 (repo foundation).

The goal is a fast loop, not coverage. `docs/rules/testing.md` defines what gets tests, how to run them and the proposed budget. The fake ACP agent replays scripted events so chat, state and workflow logic can be tested without a model.

The smoke suite builds the app, runs it in dev mode and drives it over the DevTools protocol, in scenarios that each start it with a new data folder and run side by side where the CPUs allow. The app gets a home folder of its own, bash and the system's PATH, so it runs the same on a developer's machine as in CI, without their agents' CLIs or shell configuration. Its page is 1440 by 900, the window's own size, whatever the screen, and its terminals draw without WebGL, so every system lays out and shows the same. It measures the targets in `12-stack-packaging.md`. The pre-push hook and CI select tests and smoke coverage by change (`scripts/changes.ts`, `docs/decisions/0095-checks-follow-the-change.md`).

`check` selects changed packages and their dependents with `pnpm -r --filter "...[origin/main]" --filter "!yaa"`, excluding the workspace root. On pnpm 12, committed, staged and modified files count, but untracked files do not. CI uses the same filter for pull requests that change only packages; `check:all` runs everything on `main`.
