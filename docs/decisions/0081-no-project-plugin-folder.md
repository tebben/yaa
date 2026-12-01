# 0081 No per-project plugin folder

Status: decided, 2026-12-01. Supersedes `0080-project-plugins-run-without-approval.md`.

Context: M3 step 11 planned an optional plugin folder in a project's repository, beside the user's folder. Showing its plugins only in that project would mean changing how the window registers every contribution.

Decision: there is no per-project plugin folder. Plugins are built in or in the user's folder, and the user's are offered in every project.

Rejected: a folder in the repository. Committing a plugin to a repository is an odd way to hand it out, and a user's own plugin is already there in every project, to use or not.

Consequences: yaa runs no plugin code that a repository brings. Can be reopened with a new decision file.
