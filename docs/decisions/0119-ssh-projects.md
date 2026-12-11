# 0119 SSH projects: an SSH transport in core, no remote worker

Status: decided, 2026-12-10. Spike for issue 267. The spike's scripts ran in a throwaway container and are not kept; what they did is described below.

Context: a project is a local folder (`docs/spec/02-worktrees.md`). To add a git repository on a host reached over SSH, core needs git, files, terminals, agents and search to work on that host. Two ways: core keeps running everything itself and reaches the host through multiplexed SSH, or a yaa worker process runs on the host and core talks to it over one SSH channel.

Versions: OpenSSH 9.6p1 client and server, git 2.43.0, Node 22.23.5, Linux. The server ran on loopback; a TCP proxy in front of it delayed each direction by 25 ms to give a 50 ms round trip. The worker was a 10-line Node script answering newline-delimited JSON git requests over `ssh host node worker.mjs`. The repository was this one.

## Findings

| `git status` on the host | No delay, median | 50 ms round trip, median |
| --- | --- | --- |
| New SSH connection per command | 224 ms | 535 ms |
| Multiplexed (`ControlMaster`), one command | 16 ms | 121 ms |
| Multiplexed, 8 git commands at once | 35 ms | 134 ms |
| Worker, one command | 7 ms | 59 ms |
| Worker, 8 git commands at once | 11 ms | 64 ms |
| Local, for comparison | 7 ms | 8 ms |

- **Cost per command:** a multiplexed command takes two round trips (open the channel, run), a worker request one. Commands run side by side on one connection in both, so a burst costs about what one command does. A connection per command is too slow to use.
- **Terminal:** `ssh -tt host` under a local PTY gives a remote PTY with the right `TERM`; resize follows the local PTY.
- **Agent:** a program started with `ssh host 'cd <dir> && exec <agent>'` has clean binary stdin and stdout, which is all ACP needs.
- **Agent tools:** `ssh -O forward -R <remote socket>:<local socket>` on the running master gave a remote process a connection to a unix socket served locally, so the MCP bridge (`docs/decisions/0079-agent-tools-over-mcp.md`) can reach core's socket from the host.
- **Stopping a process:** closing the channel of a command without a PTY does not end it: `sleep 300` kept running on the host. Starting it as `setsid sh -c 'echo $$; exec <command>'` gives its process group as the first line, and `kill -TERM -- -<group>` over a second channel ended it and what it had started.
- **Watching files:** the host had no `inotifywait`, `fswatch` or `watchman`, and none can be assumed. A shell loop on one channel that hashes `git status` and the index's and HEAD's modification times each second reported a new file 0.65 s after it appeared, with no round trips while nothing changes. Core's watcher only ever reports "something changed" (`packages/core/lib/files/watch-tree.ts`), so this is enough for it. A worker could use the kernel's file events instead.
- **Failures** arrive as exit code 255 with one line on stderr: `Connection refused`, `Could not resolve hostname`, `Permission denied (publickey)`. Git's own failures keep their exit code and message (`cannot change to '/nope': No such file or directory`). With `BatchMode=yes` nothing prompts.
- **Hosts:** `ssh -G <host>` resolves a host as the user's configuration defines it, so `~/.ssh/config`, `ProxyJump`, the agent and `known_hosts` apply without yaa reading them.
- **A worker needs a runtime on the host:** Node, which a server need not have, or a binary yaa builds per platform, copies over and keeps at its own version.
- Not verified: a host that asks for a password or a key's passphrase without an agent; a dropped connection mid-command and how fast the master notices; hosts other than Linux; file reads and writes over SFTP (the test server had no SFTP subsystem) against `cat` over a channel; the cost of the watch loop in a very large repository.

## Decision

- **Where things run.** A project has a machine: this one, or an SSH host. Everything that works in a worktree runs on its project's machine: git, file reads and writes, search, terminals, setup and teardown steps, and agents. Core, the database, plugins and the UI stay local. An SSH project's worktrees are created on its host.
- **One seam in core.** Core gets a machine interface with the few things it does to one ("host" already names a code host in `docs/glossary.md`): run a program and collect its output, start a long-lived program with stdio, start a PTY, read, write, list and remove files, and watch a tree. The local machine is today's code behind it. Git, files, search, terminals, steps and agent processes take a machine instead of calling `node:child_process` and `node:fs` themselves.
- **An SSH host through the system's `ssh`,** with one `ControlMaster` connection per host that yaa owns (its own `ControlPath`, `BatchMode=yes`). Not an SSH library: the user's configuration, agent, jump hosts and known hosts work as they do in their terminal. The host needs `git` and a POSIX shell, nothing installed by yaa. Processes start in their own group and are stopped by group, files are watched with the poll loop, and agent tools reach core through a reverse-forwarded socket, each as found above.
- **Connection state** per SSH host is derived from the master: connecting, connected, or disconnected with ssh's reason. A lost connection ends that host's agents and terminals as a core restart does; reconnecting is one action.
- **Ports.** A server or container started in an SSH project listens on the host, so the local browser cannot reach it. A Forward port command forwards a local port to one on the host over the same connection (`ssh -O forward -L`, not tried in the spike; the reverse direction was), and lists and closes the forwards. Finding ports by itself is left out.
- **Agents** run on the host, so the agent program must be installed and signed in there. A provider's detection runs per machine: every provider call names the machine the agent runs on, and the plugin host asks core for that host's programs and files. ssh gives a command a short `PATH`, so core reads the `PATH` of the user's interactive login shell (`-ilc`, so `~/.zshrc` and `~/.bashrc` count, as on this machine) once per host, after connecting, and uses it to find and run programs and to start agents. A plugin's agent module and the MCP bridge are single files, which core copies to the host and runs with the `node` there. That is the one thing of yaa's on a host, and only for agents; the alternative, asking the user to install the bridge, was rejected as a setup step with nothing to gain.
- Rejected: a remote worker. It saves one round trip per command and gets file events and process control natively, but needs Node or a per-platform binary on every host, an install and update step, and a protocol kept compatible across versions. The measured gap (121 ms against 59 ms at a 50 ms round trip) does not pay for that. The machine interface is the place a worker would plug in later if polling or latency proves too costly.
- Rejected: running the whole core on the host, as VS Code Remote does. State, plugins and the database would split across machines, and the UI would have to merge several cores.

## Consequences

- `docs/spec/00-overview.md` gains machines: core spawns agents and PTYs on a project's machine, not always locally.
- Agent provider plugins find, detect and query their program (`claude`, `copilot`, `agy`) and install the Claude adapter on the host the agent runs on. Each `AgentProvider` method is given a `machine` with that machine's `programs` and `userFiles`, a breaking change to the plugin API; the plugin context's own `programs` and `userFiles` stay this machine's, for connectors.
- `gh` and `glab` stay local, with the local sign-in, whether or not the host has them: every call names its repository with `-R` and none runs in a worktree. A code host only the SSH host can reach is not covered.
- Core's worktree code (git, files, search, terminals, steps, projects, review) may not import Node's file and process modules or `node-pty`; a lint rule in `biome.json` refuses them, so new code cannot go around the machine.
- Local-only actions, such as revealing in the file manager, are hidden for SSH projects.
- Core's services take a folder and ask which machine it is on; the answer comes from the project list (a project's or worktree's path), and from a claim while a folder is being added. So services keep their signatures, and one folder path can be listed once across machines. Rejected: passing the machine through every call, which touches every request for a clash of paths that is rare.
- The plugin API hands a plugin a worktree's folder as a bare path today. Before 1.0 it becomes something that names the machine too, so a plugin cannot read a local folder of the same path by mistake.
- Build order: `docs/plan.md`, SSH projects.
