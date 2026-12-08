# 0071 Annotations: anchoring, old lines and writing them

Status: decided, 2026-11-30. Within a review, sending queues instead of being refused (`0092-reviews-with-an-agent.md`); queue ownership changed in `0110-core-prompt-queue.md`.

Context: `0050-core-owns-annotations.md` leaves open which text an annotation's lines are found in, how they are found again, where they are placed in a view whose text differs from it, how one is written in the editor, and what sending does while the chat is busy.

Decision:
- An annotation names its text: the worktree's files for the new side of a change, HEAD or the index for the old side. A comment on the new side of a staged diff follows the file on disk, which is what the agent changes.
- Its lines are found again by the lines themselves, trailing space aside, with up to three lines on each side choosing between copies. Several copies with nothing around them as it was, or a line of brackets alone in new surroundings, is a guess and counts as not found. The snippet is never updated, so repeated edits cannot walk an annotation elsewhere.
- The search is a pure function in `contracts`, so a view places annotations in the text it shows, unsaved edits and a staged diff included, as core does on disk.
- A comment is written in a box under the code, not inside Monaco, and then shows inline under its lines. The editor captures the keyboard, so a text box inside it would need the plugin API to release keys again for an element, and Monaco's own key handling on top.
- A diff too narrow for two sides stays inline as before; Monaco then hides the old side's editor, so its annotations are drawn and added only side by side.
- Sending is refused while the active chat's turn runs, and the annotations stay open. The queue for messages is the chat panel's own.

Rejected: a comment on the new side of a staged diff following the index, which an agent's edits never change; updating the snippet after each move; steering a running turn, which only some agents take.

Consequences: an annotation made on a staged diff whose lines have unstaged changes is stale from the start.
