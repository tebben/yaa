# 0084 Connectors, issue trackers and change requests

Status: decided, 2026-12-01.

Context: the connectors spec described a connector as a plugin that implements a source-control or issue-tracker interface, with one generic issue list in the project overview. The user wants more: connectors as signed-in services listed in settings with their status and an easy way to sign in, which plugins then use; one pull or merge request panel that works on GitHub and GitLab; and an issue tracker chosen per project, whose panels suit the tracker, since a Jira board and GitHub issues have little in common. Jira authentication was an open question.

Decision:
- **A connector is access, not a feature.** It contributes detection, sign-in state, sign-in and a typed service. Features are plugins that call it: the pull requests plugin, and each tracker's panels. Built-in: GitHub (`gh`, source control and issues), GitLab (`glab`, source control and issues) and Jira (REST API, issues). A Connectors settings page shows them as the Agents page shows providers.
- **One change-request panel.** Source control keeps one interface, so the pull requests plugin has no host-specific code. Code and docs call both a change request; the UI uses the host's words (PR, MR), so neither user reads the other host's term.
- **Tracker-specific panels.** The issue-tracker interface shrinks to what the app itself needs: `resolveId` and `getIssue`, for starting a worktree from an issue and for the generated branch name. `listIssues` and `stats` leave it: listing, filtering, boards and counts are each tracker's own panel, as are comment, status, assign and edit.
- **One tracker per project,** chosen from the overview and stored with the project in the database, as are the Jira scope, merge method and target branch, because project settings files are M6. Project settings take them over then. The ticket prefix, branch template and branch-name prompt stay app settings until that layer.
- **The issue stays out of the repository.** Core stores a worktree's tracker and issue key with the worktree.
- **Jira signs in with a token:** email and API token for Cloud, a personal access token for Data Center, checked against the site before it is kept, held by the system keyring. Rejected: OAuth, which needs an app registered with Atlassian and a client secret that a local open-source app cannot keep.
- GitHub Projects: Later.

Consequences: the plugin API gains the connector contribution point and a way for one plugin to call another's connector through core. The source-control connector follows the `origin` remote's host. A self-hosted GitLab is marked as such by the user. How core reaches the keyring is settled when the Jira connector is built (unverified).
