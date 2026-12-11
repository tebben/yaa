# 0054 Leader menu: key sequences after a leader key

Status: decided, 2026-11-28. Terminal Escape is superseded by `0055-terminal-escape.md`; panel toggle keys and the V group by `docs/decisions/0069-views.md`.

Context: every command with a key needs a modifier combination or a single key inside one panel, and there are few left that the code editor, the terminal and the desktop do not use. A leader menu, as which-key in LazyVim, gives room for grouped keys that show themselves.

Decision:
- **Sequences are keybindings.** `leader g s` is a `key` like any other, so `when`, panel scope, user overrides, removal and precedence (`0041-keybinding-scope.md`, `0051-key-precedence-and-editor-keys.md`) apply unchanged. A separate menu registry was rejected: it would repeat all of those.
- **Sequences start with the leader.** General multi-key chords such as Ctrl K Ctrl S would need a pending state under every key, and nothing asks for them.
- **The menu is a layer** that never takes focus, and opens with no delay.
- **Two ways in.** The leader where keys are not text, and Alt Space everywhere, so the menu is one press away while typing. Ctrl Space was rejected: terminals send it to their programs and code editors open suggestions with it. A desktop that takes Alt Space for its window menu needs the binding changed.
- **A widget says when keys are not text**, so the editor passes the leader in vim normal mode without a list of vim keys in the app.
- **The terminal has insert and normal modes**, like a text field, so Space works there too. A double Escape leaves insert mode, because programs in a terminal need a single one. Rejected: one Escape to leave with Shift Escape sent as Escape, which changes how vim, fzf and agent CLIs are used; and keeping Escape in full-screen programs only, which misses inline ones.
- **Worktrees get W and panels V** in the menu, rather than LazyVim's W for windows.
- **Icons** are SVG files for plugins, as panel icons are (`0021-plugin-host-lifecycle-and-panel-icons.md`), and default to the panel's or group's, so a plugin needs no new file.
- **Panel toggle keys** are named on the panel, since a plugin binds keys only to its own commands and the toggle is the app's.

Consequences: Space no longer presses a focused button. A leader sequence in a manifest or `keybindings.json` that is also the start of a longer one is shadowed by the group, and the key check reports it for built-ins. Letters match physical keys, as single bindings do, so on a layout that moves letters the menu's letters follow QWERTY positions.
