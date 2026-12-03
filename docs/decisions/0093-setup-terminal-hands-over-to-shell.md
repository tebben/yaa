# 0093 Setup terminal hands over to a shell

Status: decided, 2026-12-03.

Context: `0053-steps-and-sign-in-in-terminals.md` ran setup in a task terminal that stayed in memory and dropped input once its commands ended, leaving the worktree's only open terminal unusable after setup.

Decision:
- Setup commands still run with `sh -c` in the task terminal so core reads each command's exit status, signal and failure lines reliably.
- While a task command runs, input reaches it and Ctrl C cancels it.
- Once setup ends, whether it succeeded or failed, the terminal keeps its screen and hands over to the user's shell in the worktree's folder, becoming a normal persisted terminal unless setup was stopped by settling, finishing, closing the terminal or quitting. Supersedes the part of `0053-steps-and-sign-in-in-terminals.md` that kept setup terminals in memory without a shell.
- Teardown and sign-in terminals keep the `0053` behaviour and do not hand over to a shell.

Consequences: after setup finishes or is cancelled with Ctrl C, the user types in the same terminal without opening a new one; exiting or closing that terminal closes its tab, settling stops the shell and keeps its directory, and restarts reopen it.
