# 0057 The editor gives up Shift H and L outside text

Status: decided, 2026-11-29.

Context: the editor gets every key but those in `keyboard.editorAppKeys` (`0051-key-precedence-and-editor-keys.md`), so the tab keys never reached the app there, and files could be switched only with Ctrl chords.

Decision: a second list, `keyboard.editorNormalKeys`, Shift H and L by default, holds the keys the editor gives up only while its keys are not text, the condition the leader already had. They run with `inputFocus` false, and the editor binds them to its previous and next file, as LazyVim does for buffers.

Rejected: adding them to `keyboard.editorAppKeys`, which would take capitals from insert mode; mapping them inside the vim package, which would hide them from `keybindings.json` and miss read-only files.

Consequences: vim's H and L (top and bottom of the screen) are gone in the editor unless the user takes the keys out of the list.
