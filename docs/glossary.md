# Glossary

One line per term. Code, specs and agents use these names; add a term when a new concept needs a fixed name.

- **Project:** a git repository added to yaa by folder.
- **Section:** a top-level part of the app in the left rail, with its own icon, optional left menu and content area, such as Projects, Settings or a plugin's own feature.
- **Worktree:** a git worktree of a project; the unit of work, with its own branch, panels, terminals, chats and usage.
- **View:** one of a project's named grids of panels, which its worktrees share.
- **Panel:** a plugin's part of the grid, such as the editor; a worktree has at most one of a kind, shown by every view that has the kind.
- **Preset:** a layout a view can start with.
- **Default branch:** the project's main branch, shown as the trunk in the left menu.
- **Main checkout:** the project's own folder, where the default branch is checked out; its first worktree, with index 0, which cannot be finished.
- **Finish:** putting a worktree away: settling it, or removing its folder and optionally deleting its branch.
- **Settled worktree:** a finished worktree kept on disk with its branch and chats, with nothing running in it, until it is reopened or removed.
- **Provider:** a plugin that connects one agent CLI; supplies detection, spawn configuration and capabilities.
- **Capability:** something a provider declares it supports, such as resume or skill toggling; the UI hides what is not declared.
- **Permission mode:** how far a worktree's agents go without asking: Manual (ask for everything), Auto (ask for risky actions) or Bypass (ask for nothing). A worktree without its own follows the default setting.
- **Session:** one running agent process with its ACP connection, owned by core, shown as a chat.
- **Turn:** one user message and the agent's work until it ends, fails or is cancelled.
- **Worktree state:** Idle, Running, Needs attention, Error or Done, derived from events.
- **State source:** one thing a worktree's state comes from: a chat, a workflow run, its setup and teardown steps, or the done mark.
- **Event log:** the append-only record of core events in SQLite that state is derived from.
- **Annotation:** a comment on a line range in a diff or file, sent to the agent as review.
- **Leader key:** the key that opens the leader menu, Space by default.
- **Leader menu:** the list of the keys that can follow the leader, grouped; a **key sequence** is keys pressed one after another.
- **Overlay:** a plugin's view over the whole window, such as a search popup, one open at a time.
- **Connector:** a plugin's signed-in access to one service, such as `gh`, `glab` or Jira, in one or more categories (source control, issue tracker), which other plugins call through core.
- **Issue tracker:** the connector a project picks for its issues: GitHub issues, GitLab issues or Jira. A worktree started from an issue keeps its key.
- **Change request:** a GitHub pull request or a GitLab merge request; the UI uses the host's own name.
- **Usage:** a worktree's tokens and agent time per provider and model, recorded per turn and per stretch of work between turns; never money.
- **Project panel:** a panel of the project overview's grid, which knows its project and no worktree.
- **Contribution point:** a registry a plugin adds to, such as panels, commands or chat renderers.
- **Workflow:** a named definition of steps started by a trigger. A **run** is one execution of it.
- **Trigger:** what starts a run: manual, event or sensor. A **sensor** polls a connector and emits events.
- **Step mode:** `auto` runs without stopping; `review` waits for approval.
- **Setup steps:** per-project files to copy and commands to run when a worktree is created.
- **Teardown steps:** per-project commands to run before a worktree's folder is removed.
