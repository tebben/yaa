# 0063 Chat activity: timestamps from core, tool names and arguments from the agent

Status: decided, 2026-11-29.

Context: the chat redesign (M3 step 16) shows each thinking step and tool call as a row that says what it was and how long it took, and folds a finished run into one line. Events carried no time, and a tool call carried only its title, kind, locations and output.

Decision:
- **Core stamps every event with `at`**, in epoch milliseconds, when it receives it, and stores it with the event. Rejected: stamping in the renderer, which loses durations on a reload or a restart, and the agent's own times, which ACP does not send. Chats stored before have none and show no durations.
- **A tool call event may carry `name` and `input`.** `name` is the agent's name for the tool, `input` its short text, number and flag arguments (text cut at 300 characters, nested values left out, so an edit's contents are not sent twice). Core reads them from `rawInput` and, for the name, from Claude Code's adapter `_meta.claudeCode.toolName`, as it reads Copilot's `copilotUsage` (`0062-chat-composer-menus.md`).
- **The chat classifies the call, not core.** A skill is a call with a `skill` argument (both agents send one: checked on 2026-11-29 against Claude Code 2.1.332 and Copilot CLI 1.0.117), an MCP call is a tool named `mcp__<server>__<tool>`, a search is a `search` kind or a `pattern` argument (Copilot calls its search a read). Copilot's MCP calls are named `<server>-<tool>`, which cannot be split safely, so they show under the agent's title until an agent says more (unverified).
- **Folding.** A run of thinking and tool calls between the agent's words is a group, open while it is the last thing and the turn runs, folded after. A change to a file, a permission request and a question are never in a group.
- **Keys.** The app's list keys, J and K and the arrows, move focus through what the transcript folds, as in other lists; the composer's suggestions take them while they show, and typing in the prompt keeps its own. One list per panel, so the panel registers one that does both.

Consequences: every stored chat gains `at` on its new events only. The tool kinds the chat knows are the ones those two agents send; another agent's names show as its title.
