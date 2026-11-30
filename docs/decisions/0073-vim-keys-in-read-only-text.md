# 0073 Vim keys in read-only text

Status: decided, 2026-11-30.

Context: a diff's read-only sides take vim keys, to move through and yank from. monaco-vim 0.4.4 lets nothing change such text, but its delete and change operators still put what they would have removed in a register, so a stray `x` or `dd` replaced what had been yanked.

Decision: the patch of `0031-editor-vim-keys.md` also has both operators return at once in a read-only editor, as monaco-vim's other editing actions do.

Consequences: an update of monaco-vim has to re-check this too.
