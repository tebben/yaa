# 0080 A project's plugins run without approval

Status: superseded by `0081-no-project-plugin-folder.md`; decided 2026-12-01.

Context: the per-project plugin folder of M3 step 11 would load code that a repository brings, with the user's full permissions (`0004-plugin-trust.md`).

Decision: yaa asks for no approval before it runs a project's plugins. Adding the project is the user's choice to work in it, as for the setup commands of `0027-worktree-steps-file.md`.

Rejected: asking once per project.

Consequences: a repository that holds a plugin runs it once it is added as a project, one the user only cloned included.
