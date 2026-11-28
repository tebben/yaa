# 0055 One Escape leaves the terminal's insert mode

Status: decided, 2026-11-28.

Context: `0054-leader-menu.md` left insert mode on a double Escape within 400 ms, so that programs kept a single one. In use it failed: presses a second or more apart did nothing, and Escape then Space, the way to the leader menu from the editor, never worked.

Decision: Escape alone leaves insert mode, as it parks a text field. Shift Escape sends the program an Escape. A longer or adjustable window was rejected: leaving should not depend on timing. This supersedes the double Escape in `0054-leader-menu.md`; the rest of it stands.

Consequences: vim, fzf and agent CLIs in the terminal need Shift Escape where they take Escape, twice for a double one.
