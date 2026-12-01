<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Connectors

Lands in: M4: GitHub, GitLab and Jira.

A connector gives the app and its plugins signed-in access to one service, so no plugin runs `gh` or calls Jira itself (`docs/decisions/0084-connectors-and-issue-trackers.md`). It is a plugin contribution: detection, sign-in state, a way to sign in, and a typed service that other plugins call through core.

- **Categories:** a connector serves one or more: source control (pull and merge requests, CI/CD state, merge) and issue tracker (issues of a project).
- **Built-in:** GitHub through the `gh` CLI (source control and issues), GitLab through the `glab` CLI (source control and issues), and Jira through its REST API (issues). Whether `glab` covers every source-control call, or some need the GitLab API with `glab`'s token, is checked when the connector is built (unverified). GitHub Projects: Later.
- **Sign-in:** GitHub and GitLab reuse the CLI's own login; signing in runs `gh auth login` or `glab auth login` in a terminal, as an agent's sign-in does (`docs/decisions/0053-steps-and-sign-in-in-terminals.md`). Jira takes a site URL, an email and an API token (Cloud) or a personal access token (Data Center), checked against the site before it is kept. Tokens live in the operating system keyring (`11-platform-services.md`).
- **Settings page:** a Connectors page lists every connector the loaded plugins contribute, grouped by category, each Connected (with the account), Signed out, Not installed or Not working (with what is wrong), with its version and a sign-in or sign-out button. It checks them when it opens, and one again by its button, as the Agents page does.

**Per-project configuration**

Each project keeps its connector choices in the database until project settings land in M6 and take them over (`11-platform-services.md`). They are edited from the project overview (`02-worktrees.md`):

- The issue tracker: none, GitHub issues, GitLab issues or Jira. One per project.
- For Jira: the site, project key or keys, an optional parent (epic) to scope to, and an optional JQL filter that overrides the rest.
- The merge method and target branch for pull or merge requests. The source-control connector follows the project's `origin` remote: GitHub for a github.com host, GitLab for a gitlab.com host or one the user marks as GitLab.

## Issue trackers

Lands in: M4.

A tracker's panels are its own plugin's: Jira's and GitHub's issues differ too much for one generic view. What the app does with any tracker goes through a small interface.

| Method | Purpose |
| --- | --- |
| `resolveId(input)` | turn `123` into `PROJ-123` using the project prefix |
| `getIssue(id)` | key, title, description, state, assignee and link |

**Issue on a worktree**

A worktree started from an issue knows it: core stores the tracker and key with the worktree, never in the repository. The worktree's issue panel shows it, and the worktree's row in the overview names it.

**Flows**

- From the tracker's overview panel: filter or search issues, then start a worktree from a row.
- From the palette: enter a ticket id; the connector resolves it, the naming strategy names the branch, and the worktree is created, optionally with the issue as the first prompt of a new chat.
- The branch is named the way a typed name is (`02-worktrees.md`): the template with the ticket prefix, or a model that gets the issue's key, title and description with the branch-name prompt the user can change. The name is shown before the worktree is created, so the user can change it. The prefix, template and prompt are app settings, per project from M6.

**GitHub and GitLab issues**

- Overview panel: open issues by default, closed ones on a toggle, filtered by text, label, assignee and author, with counts of open and closed.
- Worktree issue panel: the issue with its comments, and buttons to comment, close or reopen, assign and edit the title and description.

**Jira**

- Overview panel: the project's issues from its keys, parent or JQL, as a list or as a board with a column per status, filtered by text, assignee, type and sprint, with counts by status.
- Worktree ticket panel: the ticket with its comments, and buttons to comment, move it to another status through the transitions Jira allows, assign and edit the description.
