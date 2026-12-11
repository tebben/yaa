# 0073 Vim keys in read-only text

Status: decided, 2026-11-30.

Context: a diff's read-only sides take vim keys, to move through and yank from. The vim package lets nothing change such text and enters no insert mode in it, but its delete and change operators still put what they would have removed in a register, so a stray `x` or `dd` replaced what had been yanked. This held for `monaco-vim` and holds for `@replit/codemirror-vim-core` 0.1.0.

Decision: a pnpm patch (`patches/`, see `0031-editor-vim-keys.md`) has both operators return at once in a read-only editor.

Consequences: an update of the vim package has to re-check this.
