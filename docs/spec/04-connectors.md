## Connectors

Lands in: M4: GitHub, GitLab and Jira Cloud.

A connector gives the app and its plugins signed-in access to one service, so no plugin runs `gh` or calls Jira itself (`docs/decisions/0084-connectors-and-issue-trackers.md`). It is a plugin contribution: detection, sign-in state, a way to sign in, and a typed service that other plugins call through core.

- **Categories:** a connector serves one or more: source control (pull and merge requests, CI/CD state, merge) and issue tracker (issues of a project).
- **Built-in:** GitHub through the `gh` CLI (source control and issues), GitLab through the `glab` CLI and `glab api` (`docs/decisions/0089-gitlab-connector-through-glab.md`; source control and issues), and Jira Cloud through its REST API (issues). Jira Data Center and GitHub Projects are out of scope.
- **Fake connector:** a dev-only connector, as the fake agent is a dev-only provider (`05-agents-chat.md`), serves both categories from scripted data: change requests whose CI jobs move from queued through running to passed or failed over time, review comments, and issues with comments and statuses. The demo project uses it (`11-platform-services.md`), so every panel can be built, tried and smoke-tested without GitHub, GitLab or Jira.
- **Sign-in:** GitHub and GitLab reuse the CLI's own login; signing in runs `gh auth login` or `glab auth login` in a terminal, as an agent's sign-in does (`docs/decisions/0053-steps-and-sign-in-in-terminals.md`). Jira takes a site URL, an email and an API token, checked against the site before it is kept. Tokens live in the operating system keyring (`11-platform-services.md`).
- **Settings page:** a Connectors page lists every connector the loaded plugins contribute, grouped by category, each Connected (with the account and, for a CLI, its hosts), Signed out, Not installed or Not working (with what is wrong), with its version and a sign-in or sign-out button. It checks them when it opens, and one again by its button, as the Agents page does.
- **Polling:** there are no webhooks for a local app, so connectors poll. Core keeps one cache per repository and connector that every panel, chip and badge reads, so two views of the same request cost one call. Only what is on screen is polled: the open worktree's request fast while its checks run, the others slowly, with backoff on errors and when the service reports a rate limit. What may have changed is read again at once and then polled fast for two minutes, since the host takes a moment to show checks: after a change made from yaa (a push, creating, marking ready or merging a request) and when an agent's turn ends, for the worktree's project's request host and issue tracker, since the agent may have pushed, merged or commented itself. When a branch's request, read on its own, shows a new state, head or check result that the repository's list lacks, the list is read again, so the left menu's badge and Done on merge follow the panel within seconds (`06-git-review-pr.md`).

### Per-project configuration

Each project keeps its connector choices in the database until project settings land in M6 and take them over (`11-platform-services.md`). They are edited on the project's page in the settings screen, under Projects, where each project has one (`11-platform-services.md`):

- The issue tracker: none, or a connector with the issue-tracker category that can serve the project: the one for the host of its `origin` (GitHub issues for a GitHub remote, not GitLab's), and those that serve any repository, such as Jira. One per project. Choosing one adds its panel to the overview. A connector says which panels show its issues, `issuePanels` in its manifest: GitHub, GitLab and the fake connector share the issues plugin's; Jira has its own. A tracker may ask more of each project with `projectFields` in its manifest, shown under the tracker as text fields and kept with the project's choices as `<connector id>.<key>` (`docs/decisions/0091-jira-panels.md`).
- For Jira: the site, project key or keys, an optional parent (epic) to scope to, and an optional JQL filter that overrides the rest.
- The merge method and target branch for pull or merge requests.
- Automatic branch name generation from issues (off by default), with optional per-project overrides for the agent model and prompt from Generated text (`02-worktrees.md`, `05-agents-chat.md`).

An issue tracker on GitHub or GitLab reads the repository of the project's `origin`, as the source-control connector does. The source-control connector follows the project's `origin` remote: GitHub for a github.com host, GitLab for gitlab.com or any host `glab auth status` lists, so a self-hosted GitLab is found once `glab` is signed in to it.

## Issue trackers

Lands in: M4.

A tracker's panels are its own plugin's: Jira's and GitHub's issues differ too much for one generic view. What the app does with any tracker goes through a small interface.

| Method | Purpose |
| --- | --- |
| `resolveId(input)` | turn `123` into `PROJ-123` using the project prefix |
| `getIssue(id)` | key, title, description, state, assignee and link |

### Issue on a worktree

A worktree started from an issue knows it: core stores the tracker, key, title and link with the worktree, never in the repository. The worktree's issue panel shows it, and the worktree opens with that panel in view; a footer chip with the key and the start of the title brings the panel back into view; the worktree's row in the left menu and in the overview names the key; a generated change request names it (`05-agents-chat.md`), and `@issue` in the chat's composer attaches it to a message: key, title, description and link (`05-agents-chat.md`).

### Issue details

An issue in the tracker's overview opens its details in a modal over the overview: a click on its row or card, or Enter on it. Vertical list keys snap to each row's primary open action, and `H` and `L` move onto a row's secondary buttons (such as the worktree button) and across board columns; only the worktree button starts or opens a worktree. The modal is 720px wide and at most 80% of the window high, its body scrolling with `J`, `K`, `Ctrl D`, `Ctrl U`, `G G` and `Shift G`, with `H` and `L` reaching adjacent controls; `Escape` parks a focused text field or closes the modal when not editing, returning focus to the row (`docs/decisions/0112-generic-keyboard-navigation.md`, updating `docs/decisions/0108-issue-details-and-actions.md`). It stays open on its issue while a change made in it takes the issue off the list. It shows what the worktree's issue panel shows and has the same actions, with New worktree or Open and the branch as its primary button in place of sending to a chat, which the overview has none of. Both have, in order: the summary (state, title, key, author and age), the facts that change in place, the description and comments with a comment box, and a foot with the primary button and icon buttons (`docs/decisions/0108-issue-details-and-actions.md`).

### Flows

- From the tracker's overview panel: filter or search issues, read one's details, then start a worktree from its row or its details.
- From the palette, New worktree from issue: enter a ticket id or key; the connector resolves and reads the issue, and the naming step opens for it. One that is not found is reported and nothing is created.
- The naming step accepts a typed branch name and, when enabled for the project, offers a generated one (`02-worktrees.md`).
- There is no automatic first prompt: the app has no default agent to start. The composer's `@issue` attaches the issue, and the issue panel's button sends it to the active chat (`docs/decisions/0090-issue-tracker-flows.md`).
- yaa does not move an issue's status by itself. Moving a ticket to In progress when its worktree starts, or to In review when its request opens, is a workflow (`10-workflows.md`).

### GitHub and GitLab issues

- Overview panel: open issues by default, closed ones on a toggle, filtered by text (key, title, labels, assignee and author) and by the label or assignee clicked on a row, with counts of open and closed. It lists the 50 latest of the chosen state and filters those; the counts are the host's. A row is one line: state, key, title, labels, assignee and the worktree button.
- Worktree issue panel and details: the issue with its comments; the assignee, picked from the people the repository's issues can be given to, or nobody; the labels, each removed with its button and added from the repository's labels (GitLab's first 100 of each); buttons to comment, close or reopen and edit the title and description, which are markdown; and in the panel, one that sends the issue to the active chat.

### Jira

- Overview panel: the issues the project's keys, parent or JQL select, as a list or as a board. The board groups those results into a column per status, in Jira's status-category order (to do, in progress, done); it does not read a Jira board's own columns or swimlanes. A project with no keys, parent or JQL is asked to choose them, since Jira refuses a query with no condition. The panel reads the latest 100 tickets once and filters them itself: by text, and by an assignee chosen from the people the scope's tickets are given to, and by the type or sprint clicked on a ticket. A button in the bar opens the project's settings, where the keys, parent and JQL are. One strip of status chips shows the counts and switches each status off or on in both views; the done category starts off. The view chosen is kept. A list row is one line: type, key, title, sprint, assignee, status and the worktree button.
- Worktree ticket panel and details: the ticket with its description and comments; its status, moved through the transitions Jira allows; its assignee, searched for among the people it can be given to; its priority, from those the ticket's edit screen allows; its sprint and labels; buttons to comment and to change the title; and in the panel, one that sends the ticket to the active chat. Jira Cloud's description and comments are Atlassian Document Format, which the connector converts to markdown when it reads them, so the panel shows them read-only; editing it waits for a converter both ways (Later). Comments are written as plain text.
