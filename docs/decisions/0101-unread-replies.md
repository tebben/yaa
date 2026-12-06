# 0101 Unread replies, and what Done is called

Status: decided, 2026-12-06. Extends `0028-worktree-state-sources.md`.

Context: a worktree whose agent had answered showed Idle, the same as one nothing had happened in, and Needs attention only meant a question or permission request was waiting. Done sounded like "the agent finished" but is the user's mark, or a merged request.

Decision:
- A chat has an unread reply when a turn ends while nobody looks at it. Its worktree shows a new state, Unread reply, between Running and Done in the order. It uses the attention colour with a plain dot; Needs attention keeps the dot in a ring.
- A chat is looked at while a chat panel shows it, the panel is on screen and the window is in front. The chat panel tells core with `agent.view` as that changes; core counts the panels per chat.
- Core logs `unread` on `chat.turn.ended`, and `chat.viewed` when a chat with an unread reply is looked at. A new turn also reads the reply. Viewing itself is not logged, since it flips with every window focus.
- Done is shown as "Ready to finish", and its commands say so. The state's name in the contracts stays `done`.
- A row's or the footer's tooltip says what the state means, in a sentence per state.

Rejected: a flag next to the state instead of a state, which every place that shows a state would have to read; logging every change of viewing, which fills the event log with window focus changes; turning Done into "the agent finished", which the user's own mark and a merge cannot mean.

Consequences: a migration sets `unread` to false on the turns already stored. The tooltip says what a state means, not why this worktree has it: a question and a permission request look the same. A panel that dies without saying it stopped leaves its chat counted as looked at until core restarts. The review panel's chat is read only where the chat panel shows it.
