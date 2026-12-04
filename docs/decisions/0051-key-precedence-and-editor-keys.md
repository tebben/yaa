# 0051 Key precedence, and the keys the editor gives up

Status: decided, 2026-11-28.

Context: a key ran the first binding that applied, in registration order: the user's, the app's, then plugins' by folder name. So the app's Escape on a text field hid chat's Escape on suggestions, and whether a panel's key beat another plugin's global one depended on their names. In the editor the app took every key it bound, so Monaco lost Ctrl H, Ctrl K's chords and Ctrl Shift K and L.

Decision:
- After the user's bindings, those of the focused panel's or open overlay's own commands come before all others.
- A panel registers a command only while it can do something, so an idle one does not hold a key the app has a use for.
- The editor works as the terminal does: it gets every key but those listed in `keyboard.editorAppKeys`.
- A test resolves every built-in plugin's bindings against the app's.

Rejected: precedence by how specific a `when` is, which nobody can predict from a manifest; keeping app keys first in the editor.

Consequences: Ctrl B (the left menu) works from the editor by default, as it is in the default `keyboard.editorAppKeys`. Ctrl Shift H, J, K and L (resize) and other app keys not in the list do not work while the editor has focus. Supersedes the app-first order in `0041-keybinding-scope.md`'s context; its scoping rules stand.
