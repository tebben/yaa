# Recipes

The files each common change touches, in the order to write them. The rules in `docs/rules/` apply to all of them.

## A new built-in plugin
1. Copy the shape of `plugins/hello` (backend and view) or `plugins/git` (view only): `plugin.json`, `package.json` with an export per root file, `ui.ts`, `icon.svg`, code in `lib/`.
2. Name only the entry modules you have in the manifest (`main`, `ui`, `styles`).
3. `pnpm install`, `pnpm run plugins:build`, then `pnpm run dev`.

## Something a view asks of core
1. The request, or event, in the contracts file of its domain: `packages/contracts/{project,terminal,agent,worktree}-protocol.ts`, or `core-protocol.ts` for the app's own.
2. Its handler beside the domain in core: `packages/core/lib/<domain>/<domain>-requests.ts`, or `core-server.ts` for the app's own and every event.
3. For a plugin: the type in `packages/plugin-api/ui.ts`, and what fills it in `apps/web/lib/plugins/` (`view-context.ts` for panels and overlays alike, `panel-context.ts` for panels only). Register what it leaves behind with `track`.
4. The API surface in `docs/spec/03-plugins.md`.

## A command and its key
- In a plugin: the command and binding in `plugin.json`, the handler with `panel.commands.register` or `overlay.commands.register`. Next and previous in a list come from `list()`, not from commands.
- In the app: the command in `apps/web/lib/app-commands.ts` (or the feature's `*-commands.ts`), its key in `packages/commands/lib/default-keybindings.ts`.
- A leader menu key is a binding such as `leader g s`: the app's own beside its other keys, a plugin's in `plugin.json`, `global` unless only the focused panel should show it. The command needs a title. A new group goes in `packages/commands/lib/app-key-groups.ts` with its icon in `apps/web/lib/leader/key-groups.ts`, or in the plugin's `keyGroups`.
- A key the editor or terminal must give up goes in its default list in `packages/contracts/settings.ts`.
- `pnpm run check:keys` says when a binding no longer reaches its command.

## A setting
- Core's: the spec in `coreSettings` in `packages/contracts/settings.ts`, and its place on the settings screen in `coreSettingsSections` in `apps/web/lib/settings/core-sections.ts`.
- A plugin's: `contributes.settings` in `plugin.json`; a view reads it with `settings.watch`.

## A database change
- Append one SQL script to `packages/core/lib/storage/migrations.ts`. Never edit one that has shipped.
- Read and write it in a store in `packages/core/lib/storage/`, with a Zod schema per row; use `inTransaction` for writes that belong together.

## Something to try in the dev app
- A file: add it to `apps/desktop/demo/`, which the demo project's first commit holds. A name that starts with a dot is stored with `_` instead and listed in `scripts/demo/repository.ts`.
- A state of a worktree, such as changes or a conflict: a scenario in `apps/desktop/scripts/demo/scenarios.ts`.
- See it with `pnpm run dev --fresh`.

## A step in the smoke test
- The flow's module in `apps/desktop/scripts/smoke/`, with the shared actions from `page.ts`, called from the scenario it belongs to in `smoke/scenarios.ts`. A new scenario also joins the smoke job's matrix in `.github/workflows/check.yml`.

## A release
1. Merge release-please's pull request, "chore: release X.Y.Z". The version and `CHANGELOG.md` come from the commit titles on `main` since the last release, so write pull request titles and direct commits as conventional commits (`docs/rules/commits.md`).
2. Its checks start only with a `RELEASE_PLEASE_TOKEN` secret; without one, close and reopen the pull request.
3. `release.yml` builds, attaches and publishes. If a job fails, rerun the failed jobs: the draft release waits.

## A new Claude Code adapter version
1. Change it in `plugins/claude/adapter/package.json`, then `npm install --package-lock-only --ignore-scripts` in that folder (`docs/decisions/0058-claude-adapter-download.md`).
