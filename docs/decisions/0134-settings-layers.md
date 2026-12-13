# 0134 Settings layers kept in yaa's config folder, and the Settings screen with scopes

Status: decided, 2026-12-13. Mockup: `docs/design/mockups/Settings.png`.

Context: M6 promises project and worktree settings layers (`docs/spec/11-platform-services.md`). The obvious place for a project's settings is a committed `.yaa/settings.json`, but then everyone who clones the repository gets one person's notification sounds and models, and a personal choice shows up in a diff. A project's own choices were also scattered: notification events, branch naming and issue drafting each had a bespoke control on the project page, kept in the project's config. The user found the Settings screen bland and out of line with the rest of yaa.

Decision:
- **Three layers, most specific wins:** `settings.json` (the app), then `<config>/projects/<project id>.json`, then `<config>/worktrees/<worktree id>.json`, all in yaa's config folder. Nothing goes in the repository. A setting whose spec says `scope: "app"` (appearance, keyboard, updates, the background service, workflows, notifications as a whole) is refused in a layer file and reported as a problem there. A layer file that becomes `{}` is deleted, and a worktree's file goes with the worktree.
- **The project's former choices become settings.** The project config's `notify.<event>`, `branchName.model` and `.prompt`, and `issue.model` and `.prompt` move once, at start, into the project's layer file as `notifications.<event>` and `generate.*`. The bespoke project controls go; the project page keeps what only a project chooses: its default agent, issue tracker and its fields, issue templates, merge method, target branch and naming branches from issues.
- **The Settings screen picks a scope** in a tray in the page head: 1 App, 2 the project, 3 the worktree, each with a picker. At project or worktree scope a change writes that layer, and app-only rows and pages are dimmed. Each row is tagged with the layer its value comes from; a Details panel lists each layer's value for the selected row, the one in use marked, with Reset to the layer below. Set here only (F) keeps the rows the scope's own file sets.
- **yaa Light** is a quick light theme in yaa's own colours and the default light theme. The user does not use a light theme, so it gets no design round of its own.

Rejected: a committed `.yaa/settings.json` for the project layer, which shares one person's choices with everyone; a separate settings page per project for every setting, which repeats the app's pages; keeping the bespoke project controls beside the layers.

Consequences: a project's settings do not travel with the repository; a team that wants shared defaults needs another mechanism later (export and import, `docs/plan.md`). Core resolves a setting for a worktree, so notifications, generated text, reviews, the permission mode and the `yaa` tools read the worktree's value.
