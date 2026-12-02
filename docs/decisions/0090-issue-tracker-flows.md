# 0090 Issue tracker flows

Status: decided, 2026-12-02. Settles how issue trackers are chosen, how a worktree starts from an issue and how the issue reaches the chat and the change request (`docs/spec/04-connectors.md`). Review comments as annotations leave M4: the plan drops that step.

Context: step 5 of M4 joins connectors (`0084-connectors-and-issue-trackers.md`), the project overview (`0086-project-overview-grid.md`), worktree creation and the chat. The spec leaves open where the choice is made, what the first prompt of a worktree from an issue is, and which connector's panel the overview shows.

Decision:
- **A page per project in the settings screen,** under Projects, holds the connector choices: issue tracker, merge method and target branch. Settings stay in one place, so the overview has no button for them. The tracker list offers the connector for the host of the project's `origin` and those that serve any repository, such as Jira. Choosing a tracker adds its panel to the overview. The choices are stored as before (`project_connectors`), and a change is announced so open panels read the tracker again.
- **A connector names its panels.** An issue-tracker connector's manifest says which project panel and which worktree panel show its issues (`issuePanels`). GitHub, GitLab and the fake connector speak one issues protocol and share the issues plugin's panels; Jira brings its own in step 6.
- **The issue is stored with the worktree** as tracker, key, title and link, in one JSON column, so the left menu, rows and the footer chip need no call to the tracker. Core never writes it to the repository.
- **Starting from an issue** goes through the naming step: the name field starts with the key and title, shows the branch as it is typed, and Ctrl G has the model write a name from the issue's title and description, with the key kept in front. A panel row and the palette command (ticket id typed, resolved and read through the connector) lead to the same step.
- **No automatic first prompt.** The app has no default agent to start for the user, so a new chat cannot be opened and filled for them. The composer's `@issue` attaches the issue as text, and the issue panel has a button that sends it to the active chat, as a failed check is sent (`docs/spec/06-git-review-pr.md`).
- **`Closes #12`** goes into a change request's description, prefilled or generated, when the issue's key is a plain number, which is GitHub's and GitLab's. The title prefix for Jira keys comes with Jira. This lives in the pull requests plugin, which owns the form, not in core.
- **Issue lists are not paged.** GitHub and GitLab panels show the 50 latest issues of the chosen state, with the totals from the host, and filter what is loaded.

Consequences: contracts gain the issue reference, the tracker match, the project config write and its event, the `issue` attachment and `issuePanels`; the plugin API gains `issueTrackerFor`, `watchIssueTracker`, `issue` and `createWorktreeFromIssue`.
