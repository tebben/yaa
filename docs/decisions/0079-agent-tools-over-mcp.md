# 0079 Agents get yaa's tools over MCP

Status: decided, 2026-12-01.

Context: M3 step 11 gives agents tools to write plugins and left open how they reach the agent. Later milestones may give agents more of the app. ACP lets a client pass MCP servers when it opens a session; every agent has to accept stdio ones, and HTTP is optional.

Tried: Claude Code 2.1.332 through `claude-agent-acp` 0.112.0, Copilot CLI 1.0.117 and Antigravity CLI (ACP server 1.5.20) each started a stdio MCP server passed in `session/new`, called its tool and answered with the result. Antigravity CLI advertises no HTTP support.

Decision:
- Core is the MCP server, built on `@modelcontextprotocol/server` 2.4.0, and passes it to every chat's session as a stdio server named `yaa`.
- The program the agent starts only carries its stdio to a Unix socket of core's, in a folder only the user can enter. A token per session says whose worktree a connection is for, and stops working when the agent exits.
- The authoring guide comes from the server, as a tool, not as a skill file.
- The server is listed with the worktree's MCP servers, where it can be switched off for any agent.

Rejected: commands the agent runs in its shell, which need instructions installed in each agent's own skill folder and an interface of status and log files; HTTP on localhost, which Antigravity CLI does not advertise; writing the tool definitions into each agent's configuration.

Consequences: each session starts one more small process, and its tool definitions take room in the agent's context. A tool call waits for the agent's permission as any other does. New tools are added in one place.
