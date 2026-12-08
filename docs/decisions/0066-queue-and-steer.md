# 0066 Queued messages and steering

Status: decided, 2026-11-29. The UI-owned queue is superseded by `0110-core-prompt-queue.md`; steering and keys remain.

Context: the chat refused to send while a turn ran and left the draft in the prompt (`docs/spec/05-agents-chat.md`). The user asked for queued messages and steering. ACP has no way to send a message into a running turn.

Decision:
- **Queue in the chat.** A message written while a turn runs waits in the chat's state, per chat, and goes out as the turn ends. It is not kept by core, so a reload drops it, as it drops drafts (`0034-chat-plugin.md`). A turn that was stopped or failed leaves the queue waiting: the user stopped it, and the next message may no longer be wanted.
- **Steer where the agent says it can.** Claude Code's adapter advertises `_meta.steering.supported` in its `initialize` answer and takes the request `_session/steering`, which injects the message into the running turn; it aborts the current generation and runs the message as a second one (read in the adapter's source and exercised by the fake agent, which plays the same extension; not run against a live Claude turn). Core sends `idleBehavior: promptRequired`, so a turn that ended on the way answers `promptRequired` and the message starts a turn instead. Copilot CLI advertises nothing, so its chat queues only and shows no steer controls. Rejected: steering by cancelling and prompting again, which loses the turn's work.
- **Core emits the message as a prompt event marked `steered`**, so the transcript and a restored chat show where it went in.
- Keys: Ctrl Enter steers, Alt Up brings the last queued message back.

Consequences: `steering` joins the capabilities event, and the plugin API gains `agents.steer`. `_session/steering` is an extension named in one adapter, so it may change; the fake agent plays the same one for tests.
