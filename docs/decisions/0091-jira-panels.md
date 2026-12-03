# 0091 Jira panels

Status: decided, 2026-12-02. Settles how Jira's overview panel and ticket panel work and how a project says what Jira shows (`docs/spec/04-connectors.md`, `docs/decisions/0090-issue-tracker-flows.md`).

Context: step 6 of M4 gives the Jira connector its panels. The connector already reads and changes tickets; what was open is where the project's keys, parent and JQL are kept, how a list of at most 100 tickets is filtered and grouped, and how Atlassian Document Format reaches a view.

Decision:
- **A connector asks for what it needs from each project** with `projectFields` in its manifest: key, label, description and placeholder, shown as text fields under the tracker on the project's settings page, and kept in the project's connector config as `<connector id>.<key>`. The app has no Jira code; the fake Jira reuses the same fields. Jira's are `projectKeys` (separated by commas or spaces), `parent` and `jql`. JQL replaces the other two.
- **Jira refuses a query with no condition,** so a project with none of the three gets a card in the panel that opens its settings, not a list of everything.
- **The panel reads the scope once and filters in the view.** The 100 latest tickets by update come in one cached call per scope; text, assignee, type and sprint narrow them locally, so typing costs no call. `jira.listIssues` takes the scope only; the status counts are the panel's. The assignee is chosen from one select that lists only the people the scope's tickets are given to (Unassigned last), never the site's users; type and sprint are clicked on a ticket, as GitHub's labels are, and show as removable chips. A settings button in the bar opens the project's page, where the keys, parent and JQL are.
- **Statuses are switches.** One strip of chips names each status with its count; a chip switches that status off or on in both the list and the board. The done category starts off, so the board shows work in hand. Columns follow the category order (to do, in progress, done) and then the name.
- **The view (list or board) is kept** with the panel's storage.
- **ADF becomes markdown in the connector.** Descriptions and comments are converted once when read, so every panel draws them with the one markdown component, and an agent gets markdown from `@issue`. Comments go out as plain text paragraphs. The `descriptionFormat` and `bodyFormat` fields, `plainDescription` and `adfDescription` go, since nothing reads another format.
- **The Sprint field** is a custom field with a different id per site; the connector finds it once through `/field` by its Jira Software type and asks for it in the search.
- **One footer chip for every tracker.** The issues plugin's chip opens the worktree panel its tracker's `issuePanels` names, so a Jira worktree shows one chip, not two.
- **The title prefix** is `PROJ-123: title`, added by the pull requests plugin to a prefilled or generated title when the key is not a plain number and the title does not start with it.
- **The fake Jira** is a second connector of the fake connector plugin, with scripted tickets in four statuses, people, comments and transitions. The demo project's config holds its keys, so choosing it as the tracker shows its panels.

Consequences: `ui` gains the notice card, the issue absence, comments list, comment box, footer chip and worktree button that the issues and Jira plugins share; the manifest gains `projectFields`.
