# 0067 Built-in themes

Status: decided, 2026-11-29.

Context: yaa shipped one theme, and themes beyond it were planned for M6 (`docs/spec/01-ui-layout-theming.md`). The user asked to ship Ayu, Tokyo Night, all Catppuccin variants, Rosé Pine, Gruvbox, Everforest and One Dark Pro, with a picker that shows each as it is selected.

Decision:
- **Eleven themes:** yaa, the default, then Ayu Dark, Catppuccin Latte, Frappé, Macchiato and Mocha, Everforest Dark (medium), Gruvbox Dark (medium), One Dark Pro, Rosé Pine (main) and Tokyo Night (night). Every flavour was asked for of Catppuccin only, so each other family ships its main dark variant.
- **A theme is token values,** in the shape of `docs/design/tokens.json`, in `packages/ui/lib/themes`. The editor, code blocks, diffs and the terminal already read the tokens, so a theme declares no editor or Shiki theme of its own.
- **Colours** are each project's palette, mapped to yaa's surfaces, which keep the order of `0026-lighter-grid.md` in dark themes; surfaces a palette lacks are mixed from its neighbours. Sources, with their licences: `ayu-theme/ayu-colors` (MIT), `catppuccin/palette` (MIT), `sainnhe/everforest` (MIT), `morhetz/gruvbox` (MIT/X11), `Binaryify/OneDark-Pro` (MIT), `rose-pine/palette` (MIT) and `folke/tokyonight.nvim` (Apache-2.0).
- **File icons** keep the Catppuccin set's Macchiato colours in dark themes. Those colours are tokens now, and Latte repaints them.
- **One theme for the app,** the `appearance.theme` setting.

Consequences: the built-in themes and switching land in M3. M6 keeps yaa's own light theme, following the operating system, and user and plugin themes. The page draws in the yaa theme until the settings are read.
