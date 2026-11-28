# 0052 Views ask core about their worktrees

Status: decided, 2026-11-28. Supersedes the first two points of `0029-worktree-plugin-api.md`.

Context: git, files and search reached a view through its plugin's backend, which the plugin host asked core for. The files, git and editor backends only passed those requests on, three copies of the same file watching among them, so one new capability touched a contract, core, the host, the plugin API, a plugin protocol, its backend and its view. Terminals, agents and logs already talked to core directly.

Decision:
- A panel's and an overlay's context has `git`, `files`, `search` and `storage` for its worktree, which core answers directly.
- The files, git and editor plugins have no backend.
- The backend API loses worktrees, git, files, search and storage, which nothing else used. A backend keeps providers, programs, user files, commands, logs and serving its own views; it gets worktree access again when a plugin has work there that no view does.
- Core keeps a worktree watched while a window that asked is connected.

Rejected: keeping both routes, which leaves two ways to do one thing.

Consequences: a plugin host crash no longer touches the files, git or editor panels. The plugin boundary lint is unchanged: plugins still reach core only through the API.
