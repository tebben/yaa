# 0094 Kanagawa themes

Status: decided, 2026-12-03.

Context: issue #141 asks to add Kanagawa Wave and Kanagawa Dragon to the built-in theme picker.

Decision:
- Add both dark themes as token overrides in `packages/ui/lib/themes`. Map their surfaces, text, accent, state colours, syntax, terminal and diff colours from the Kanagawa palette.
- Credit `rebelot/kanagawa.nvim` (MIT), the source of both palettes.
- Keep muted text at or above 4.5:1 contrast against each theme's main surface.

Consequences: both themes use the existing runtime path for the shell, Monaco, code blocks, diffs and terminal. The theme picker lists both.
