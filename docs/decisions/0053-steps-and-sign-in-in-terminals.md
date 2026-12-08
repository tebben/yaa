# 0053 Setup, teardown and sign-in run in terminals

Status: decided, 2026-11-28. Supersedes `0023-setup-output-and-sign-in-before-the-terminal.md`. Setup terminal lifetime is superseded by `0093-setup-terminal-hands-over-to-shell.md`.

Context: M3 step 4 moves setup and teardown output and agent sign-in into the app's terminals, which so far ran only the user's shell and closed when it exited (`0033-terminal-flow-and-input.md`).

Decision:
- Core opens **task terminals**: a terminal whose programs core chooses, one after the other, with lines of core's own between them. It never exits by itself. Core keeps it in memory only, since there is nothing to restart after the app closed.
- A phase has one terminal named after it, holding every step. Commands run with `sh -c` as before, now with input. A command has ended when its shell exits; what it left in the background gets the terminal's hang-up.
- The failed event keeps the last lines as plain text; the log gets one line per step instead of every line of output.
- A provider's manifest names its login command, so it is known for an agent that cannot report its sign-in state, such as Copilot CLI. `authStatus` no longer returns it.

Rejected: a terminal per command, which scatters one setup over several tabs; running steps in the user's interactive shell, whose prompt and exit status core cannot read reliably.

Consequences: a setup command that waits for input keeps the worktree Running until someone answers it or closes the terminal. Setup commands see a terminal, so some print colours and progress bars.
