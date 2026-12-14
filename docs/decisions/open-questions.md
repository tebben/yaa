# Open questions and risks

Each open question becomes a spike or a decision file in this folder. When one is closed, strike it through here and link the decision file.

## Open questions

- **Other platforms:** who tries the macOS and Windows builds on a real machine; they ship since 0.3.0 but have only run on CI (`0059-packages-and-releases.md`).
- **Reviews** (`docs/spec/14-review.md`):
  - Whether a review keeps rounds (what was published when, and what the next review changed), or only the latest state with a published link per finding.
  - How much of the base diff `review_context` hands the agent itself, against the agent running `git diff` on its own, for agents that read slowly through tools.

- **Knowledge base** (`docs/spec/16-knowledge-base.md`):
  - The default local OCR model, from a bake-off of LightOnOCR-2, PaddleOCR-VL and Granite Docling on English, Dutch and French pages in K2. The candidates are pinned and the bake-off script runs them (`docs/spec/16-knowledge-base.md`, Model runtime); what is left is running it on real pages. LightOnOCR-2 is offered until then.
  - How a pinned fact reaches each provider's new chats: the `yaa` MCP server's instructions, a resource, or the first prompt.
  - Whether yaa ships its own multi-tenant Microsoft Entra app registration for the Microsoft 365 connector, so users need no client id of their own; until then each user registers one (`docs/spec/04-connectors.md`, Messages).

## Closed

- ~~Licence~~: `0001-licence-mit.md`
- ~~Package manager and runtime~~: `0002-pnpm-and-node.md`
- ~~Linux updates~~: `0060-auto-update.md`
- ~~Plugin trust~~: `0004-plugin-trust.md`
- ~~Generated text model~~: `0007-generated-text-model.md`
- ~~Worktree location~~: `0010-worktree-location.md`
- ~~Plugin API stability~~: `0011-plugin-api-unstable-until-m6.md` (superseded by `0114-plugin-api-unstable-until-1-0.md`)
- ~~Team sharing~~: `0012-no-team-sharing.md`
- ~~Runtime schema library~~: `0013-zod-schemas.md`
- ~~ACP coverage~~: `0014-acp-coverage.md`
- ~~Plugin UI loading~~: `0015-plugin-ui-loading.md`
- ~~Grid~~: `0016-dock-grid-dockview.md`
- ~~Ghostty~~: `0017-terminal-xterm-first.md`
- ~~Core transport~~: `0018-core-transport-messageport.md`
- ~~SQLite binding~~: `0019-native-modules-node-sqlite.md`
- ~~Terminal flow control, IME, Kitty keyboard protocol and font fallback~~: `0033-terminal-flow-and-input.md`
- ~~Jira authentication~~: `0084-connectors-and-issue-trackers.md`
- ~~Review chat and queued questions~~: `0092-reviews-with-an-agent.md`
- ~~SSH projects: a transport in core or a remote worker~~: `0119-ssh-projects.md`
- ~~Workflow format~~ and ~~unattended runs~~: `0133-workflows.md`, with the guardrails in `docs/spec/10-workflows.md`

## Risks

- **Agent capability gaps:** each agent exposes different data. The provider interface declares capabilities, and the UI hides what an agent cannot do instead of faking it.
- **Plugin hot reload with Svelte** needs a compiler, which the app ships for the user's plugins (`0078-plugin-build-in-the-installed-app.md`). A replaced module is never evicted, so memory grows with each change until a reload.
- **Prompt injection in unattended runs:** ticket and PR text becomes agent input. The guardrails in `docs/spec/10-workflows.md` limit what such a run may do.
- **Scope:** the plugin platform and the built-in plugins grow together. Milestones keep the first slice small: shell, chat and worktrees before integrations.
