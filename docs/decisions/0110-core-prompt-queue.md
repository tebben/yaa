# 0110 Core owns prompt scheduling

Status: accepted, 2026-12-07. Supersedes the UI-owned queue in `0066-queue-and-steer.md`, with the user's approval on #125. Steering and the keys stay unchanged.

Context: chat and review could each send a prompt before the other observed its prompt event. Steering could also require a new turn before the old prompt response arrived. Both races reached ACP's "A turn is already running" invariant.

Decision:
- Core owns one queue per chat for chat messages, review actions and other prompts. Dispatch reserves the session before awaiting its connection or a steering reply. Normal messages run one per completed turn.
- Queued messages have stable ids. Chat and review subscribe to the same queue and cancel by id. Review actions include their label and finding ids; verification follows a fix only after that fix was dispatched.
- Core stores queue events with the chat. A renderer reload keeps the queue. After an app restart, a stopped turn or a failed turn, the queue waits until the user sends or steers again.
- When steering answers `promptRequired`, core waits for the old prompt response before starting the new turn. It never cancels a turn to steer.

Consequences: contracts and the plugin API gain queue events and cancellation by id. The chat no longer dispatches its own queue, and review no longer has a second prompt queue.
