# yaa docs

Read this first, then the rule and spec files for the task; do not read every spec by default. Spec subsections have headings so you can jump to the relevant topic. Authority order when sources disagree:
1. `docs/rules/*.md` (code conventions)
2. `docs/spec/*.md` (what we build and why)
3. `docs/design/ui.md` + `tokens.json` (how it looks)
4. `docs/design/mockups/` (a guide only, not a pixel spec)

`docs/plan.md` starts with current progress and the next step; completed milestone steps remain for references. `docs/decisions/README.md` indexes decisions and `docs/decisions/open-questions.md` lists unresolved choices. If you change behaviour, update the owning spec in the same change. How to change specs and decisions: `docs/rules/docs.md`. Domain terms: `docs/glossary.md`. Files a common change touches: `docs/recipes.md`.

## Spec index
| File | Topic |
| --- | --- |
| spec/00-overview | goals, architecture |
| spec/01-ui-layout-theming | grid, panels, keyboard model, themes (look: design/ui.md) |
| spec/02-worktrees | projects and worktrees |
| spec/03-plugins | plugin system |
| spec/04-connectors | connectors (GitHub, GitLab, Jira) and issue trackers |
| spec/05-agents-chat | ACP providers, chat |
| spec/06-git-review-pr | git panel, diffs, annotations, PRs |
| spec/07-editor-files-terminal | editor, files, terminal |
| spec/08-usage-cost | usage: tokens and agent time |
| spec/09-mcp-skills | MCP and skills per worktree |
| spec/10-workflows | workflows and automations |
| spec/11-platform-services | sessions, permissions, notifications, search, settings, logs |
| spec/12-stack-packaging | stack, performance, Linux packaging |
| spec/13-repo-conventions | repo layout, Svelte structure, AGENTS.md, testing |
| spec/14-review | reviews with an agent: findings, the report, publishing |
| spec/15-yap | Yap, the mascot: showing, playing, movement, look |
| spec/16-knowledge-base | knowledge base: storage, ingest, search, spaces, facts, the Knowledge section |

Milestones are in `docs/plan.md`.
