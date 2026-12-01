<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Layout, panels and keyboard model

Lands in: M1. Views: M3. The vim layer: Later; the editor's vim keys: M3.

This file says what the shell does. How it looks (colours, borders, focus styling) is in `docs/design/ui.md` and `docs/design/tokens.json`.

The window is a fixed shell around a user-arrangeable grid: a header across the top and a footer across the bottom, and between them a left menu and the grid of panels. The header and footer show information for the selected project and worktree.

**Shell**

- **Left menu:** the project list, hidden and shown again with Ctrl B or the button that leads the header. Each project expands to its main checkout, marked as the default branch, and its worktrees, each with a state badge (see `02-worktrees.md`); a collapsed project shows how many worktrees it has. Selecting a project opens its overview; selecting a worktree opens its grid, and the header shows its views only then. A search field above the list, focused with / while focus is outside the grid or no panel is open, filters it as you type with the palette's matching: a project whose name matches keeps all its worktrees, otherwise only the worktrees whose branch matches show. Enter moves to the first result, Escape clears the search and moves to the list. The add button opens the system's folder picker. A hovered project shows a new worktree button and a remove button, which takes it off the list as the palette's Remove project does; a hovered worktree shows a finish button. These buttons take no tab stop: keys reach the same through the palette.
- **Header:** leads with a button that hides and shows the left menu, in the same place whether the menu is open or not. While the menu is open, the name "yaa" follows it in the wordmark's Geist (`docs/design/ui.md`); while it is closed, the name is hidden. Then the current project and worktree, with slots on the left, centre and right that plugins can fill, and at its end the views (see Views).
- **Footer:** slots for plugins, plus core info for the selected project: branch, uncommitted change count, ahead/behind, and what git is stopped in the middle of with the number of conflicts. Plugins add chips for agent state, cost and PR status.
- **Centre grid:** every panel is contributed by a plugin (id, title, category, icon, component). Users drag panels to rearrange, split, tab and resize them. The grid shows one of the project's views (see Views). A saved layout that no longer reads as one (from an older dock version, for example) gives way to the view's preset. A panel whose kind nothing provides any more, such as one from a removed plugin, keeps its place and says so.
- **Sizes:** adding, removing or moving a panel never resizes the panels it leaves alone in proportion to each other. A panel opened at an edge of the grid takes its room from the others in proportion to their sizes; a closed panel's room goes back to its neighbours the same way; a panel dropped on another panel's edge splits that panel in half (`docs/decisions/0046-dock-proportional-sizing.md`).

**Views**

A view is a named grid of panels (`docs/decisions/0069-views.md`).

- **Per project:** a project has an ordered list of views, at least one. All its worktrees share their names, order and layouts, so a change made in one shows in the others; each worktree remembers the view it shows. A new project has one view, Code, from the Code preset. Installing a plugin adds no view.
- **Header:** the views sit flush at the header's end, each a button with its number; pointing at one shows its name. The `appearance.viewNames` setting adds names: numbers only (the default), all names, the name on the current view, or the current name before the numbers, which then never move. A button for a new view shows to their left while the views are pointed at or have focus.
- **Showing:** a click, Alt 1 to 9 by place, or Space V and the number. Space V lists the views by name. Alt 0 shows the view shown before.
- **Managing:** a view's context menu has Rename, Duplicate, Move left, Move right, Reset layout, Delete view and New view. A double click renames, and dragging moves a view. The commands act on the view on screen: Space V then N new, R rename, C duplicate, D delete, [ and ] move, 0 reset. New and Rename ask in the palette. Reset gives a view its preset's layout again, or empties one made without a preset.
- **Deleting:** acts at once; the footer offers Undo for ten seconds, which puts the view back in its place with its panels as they were. A project's only view cannot be deleted.
- **Presets:** Code (a narrow column of files over changes, the editor over a short terminal in half the width, chat on the right in a third), Review (changes, editor, chat) and Agent (chat, with the editor over the terminal). A new view starts empty or from a preset.
- **Empty view:** a view without panels shows its name, an Add panel button and the presets in the grid's place. Moving focus to the grid lands on the button.
- Attention marks on views whose panels need the user arrive with the panels that report it. Lands in: M4 (proposed).

**Panels**

- **Adding:** Add a panel to the left, right, above or below the focused one (Alt Shift H, L, K and J; Space L S and the letter; a button in the panel's header adds to the right). The palette lists the panels, by category until you type, each saying which views have it. While it is open the grid outlines where the selected panel would go, and Alt and an arrow change the side. The panel takes half the focused one's room; one already in the view takes focus instead. Add panel (Space L A, and the empty view's button) is the same, to the right.
- **One per view:** a view has at most one panel of a kind. The same kind in several views is one panel of the worktree, so it is in the same state in each: its tabs, scroll positions and unsaved text (`docs/decisions/0070-panels-across-views.md`).
- **Going to a panel:** Go to a panel (Space L G, a command per kind such as Go to Files panel, a plugin's own keys, and anything that shows something in a panel, such as opening a file) uses the view on screen if it has the panel, else shows the first view that does, else opens it at the right edge of the view on screen, as wide as it was when it last closed alone in its group while the app ran.
- A panel the user closes, or takes out by resetting a view, is let go once no view has it. One taken out from another worktree only waits, so nothing unsaved in it is lost.
- **Full screen:** a panel, with its group's other tabs, can lift out of the grid and cover the window like a dialog: Ctrl Shift F, the palette's Toggle full-screen panel, or the button beside a panel's close, and the same again puts it back. Ctrl Shift F works in the editor and the terminal too. The rest of the window dims behind it and a click there puts the panel back; its full-screen and close buttons stay in sight. While a panel is full screen, the focus keys keep focus in it, and opening or going to another panel or view shows the grid again. Full screen is not saved with the layout.
- **Panel header:** a small header with an icon, a title, buttons to add a panel beside it and to show it full screen, and a close button, so every panel can be closed with the mouse. Panels with a single purpose, such as the editor, show tabs instead of a title. Panels that share a group show as a strip of tabs that looks like the editor's file tabs; the shown panel's tabs of its own take its place in that strip, and the others show their icon and title. A panel's tabs that do not fit its header move by whole tabs, so the first in sight is never cut off: buttons count the tabs out of sight on each side and bring in the next ones, the wheel moves a tab at a time, and the shown tab is brought into sight when it changes or the panel is resized. A panel may wrap them into rows instead, growing its header up to five rows, fewer in a short panel, and scrolling past that.
- **Closing by keyboard:** Ctrl W closes the focused tab, and the panel when it has none, while focus is in the grid. In a terminal in insert mode Ctrl W goes to the shell, where it deletes a word (see Keyboard model).
- **Focus:** exactly one panel is focused and is styled as `docs/design/ui.md` describes. The footer shows the input mode, for example NORMAL when the vim layer is on. Focus moves with directional keys.
- **Focus regions:** keyboard focus moves between the panels of the grid and the shell's regions: left menu, header (with the views) and footer. The focus edge shows only after a key moved focus: the focus and list keys, and the tab keys. A click anywhere, or Escape, hides it until a key moves focus again; Escape is bound to hiding it only while it shows, so it reaches everything else otherwise. A region holding focus while the edge shows gets the same edge as a focused panel, and the grid's edge gives way while it does. Inside the menu, J and K move between items; inside the header and footer, H and L. The focused item is marked. Coming back to a region or a panel lands on the item that had focus there last, or on its first item when none had, or on the region or panel itself when it has none. A text field focus lands on this way is parked (see Text fields): arriving is not editing.
- **Text fields:** keys typed in a text field, such as the menu's search, the files filter or the chat's prompt, are text. Escape parks the field: focus stays on it, it takes no typed text, and keys such as J and K act around it as they would on the panel or region holding it. Enter on a parked field or I edits it again; I elsewhere in a panel or region edits the field that had focus there last, or its first. A click in the field, or focus leaving it, also ends the parking. A command that focuses a field so you can type, such as / for the menu's search, F for the files filter or opening the chat's prompt, edits it. A panel's own Escape binding comes first where it applies, such as the menu's search, which clears and moves to the list. Monaco and the vim status line keep Escape (see Passthrough). The terminal has the same two states, entered and left as `07-editor-files-terminal.md` says.
- **Default keys:** Ctrl H, J, K and L focus the panel to the left, below, above and to the right: the nearest panel past that edge that shares some of its length, so a wide panel reaches either of two narrower ones above it; past the edge of the grid they go on to the left menu (skipped while hidden), the footer and the header. Shift H or K and Shift L or J go to the previous and next tab of the focused panel, wrapping around; they work in the grid only, and not while a text field has focus, where they type capitals. A panel with tabs of its own may take them for those, as the editor takes Shift H and L for its files (`07-editor-files-terminal.md`). Ctrl Shift H and L make the focused panel narrower and wider, Ctrl Shift K and J shorter and taller, by 5% of the grid. Adding or going to a panel focuses it. Closing the focused panel while focus is in the grid (the palette gives it back before a command runs) focuses the panel that takes its place.
- **Icons over text:** settings, plugins, close, add, search and similar controls are icon buttons with a tooltip that shows the shortcut. Text labels are for content, not for chrome.

**Command palette**

- One keystroke opens it, Ctrl Shift P by default. A command that needs a choice, such as a new worktree's start branch and name, or how far to finish one, asks for it in the palette as a next step, with its own placeholder, notes above the list and items; Enter takes the selected item and Escape cancels. It lists every registered command that has a title and whose `when` condition holds where the palette was opened (project, worktree, focused panel), each with its first key and its category. A step may show its selection in the app before it is taken, as the theme picker does (see Theming): the window is then not dimmed. Typing filters the list: the typed characters must appear in order in the category and title, case and spaces ignored, and a run of characters or a match at the start of a word ranks higher. The arrow keys, Ctrl J and K, and Ctrl N and P move the selection, Enter runs the selected command after the palette closes and focus has returned, Escape or a click outside closes it. These keys are commands too.
- **Layers:** the palette, the leader menu, or a plugin's overlay, sits in a layer over the window and owns the keyboard while it is open: only the commands of that layer have keys, whatever else is bound, in `keybindings.json` too, and every other key types in it. One layer is open at a time, so the palette cannot open over an overlay. The palette's commands, and an overlay's, have no keys while their layer is closed (an overlay's command with `reveal` is how it opens), so no binding says whether a layer is open. An open overlay's layer holds its own commands and the app's Close overlay on Escape, so one that failed to load or threw can still be closed.
- Plugins register commands, and may register a settings page that the palette's settings entry lists next to core settings. Plugin settings are rendered from a schema by default, or from a custom panel.

**Keyboard model**

- Every action is a command with an id. Keybindings map a key, or a sequence after the leader (see Leader menu), to command ids, and users can override them. Components never attach their own key listeners; Monaco and the terminal are the two exceptions below.
- **Focus contexts:** each keybinding has an optional `when` condition over context keys such as `panel.kind == terminal`, `editor.focus` or `vim.mode == normal`, like VS Code's `when` clauses. A condition is keys combined with `!`, `&&`, `||` and parentheses (`&&` binds tighter), and `key == value` or `key != value` with a bare or single-quoted value; a key on its own holds when its value is true or a non-empty string. A command can have a `when` too: it runs, and the palette lists it, only while that holds. A binding of a panel's command applies only while that panel is focused, and one of an overlay's command only while that overlay is open, so its `when` says only what more it needs; `global: true` on the binding makes it apply anywhere, such as the key that opens a panel or an overlay (`docs/decisions/0041-keybinding-scope.md`). A binding applies when its condition holds and its command is registered and can run, so a binding to a command no plugin provides does not take the key. Of the bindings that apply, the user's come first, then those of the focused panel's or open overlay's own commands, then the rest in the order registered, the app's before plugins' (`docs/decisions/0051-key-precedence-and-editor-keys.md`). A panel registers a command that backs out of something, such as one on Escape, only while there is something to back out of. Core context keys: `panel.kind` (the active panel's kind), `focus.region` (`menu`, `header`, `dock` or `footer`; `dock` when nothing has focus), `focus.list` (`vertical` or `horizontal` in a shell region), `inputFocus` (anything keys type into has focus, Monaco included), `focus.checkable` (a checkbox or radio button has focus), `textField` (a text field has focus, Monaco not included), `focus.highlight` (the focus edge shows), `project.selected` (a project is selected), `worktree.open` (a worktree is open, the main checkout included), `worktree.selected` (a worktree other than the main checkout is open), `worktree.done` (the open worktree shows Done) and `overlay.id` (the open overlay's id). Plugins add context keys under their namespace.
- **Passthrough:** Monaco, and the terminal in insert mode, receive keys first. Each has a list of the keys it gives up to the app, a setting, so a user can take a key back, or give up one they bound themselves. Every other key stays with the widget, Ctrl W and Ctrl C in a terminal included, except that while the widget says keys are not text the app gets the leader (see Leader menu), and from the editor the keys in `keyboard.editorNormalKeys` too, Shift H and L by default (`docs/decisions/0057-editor-keys-outside-text.md`). Those run as outside a text input, so `inputFocus` does not hold for them. The terminal's is `keyboard.terminalAppKeys`: by default the palette key, Ctrl H, J, K and L (focus), Ctrl Shift H, J, K and L (resize), Alt 0 to 9 (views), Alt Shift H, J, K and L (add a panel), Ctrl Shift F (full screen), Ctrl Shift S (search in files), Ctrl Shift N and Alt J, K and A (worktrees), and the terminal's own keys but paste (see `07-editor-files-terminal.md`). The editor's is `keyboard.editorAppKeys`: by default the palette and settings keys, Ctrl H, J, K and L (focus), the view and add panel keys, full screen, search in files, the worktree keys, the terminal's focus and new keys, and the editor's own keys, quick open and the annotation keys among them. Escape stays with the editor; in the terminal it leaves insert mode (`07-editor-files-terminal.md`).
- Electron's default application menu is replaced, so its accelerators do not take app keys.
- Focus moves between panels with directional keys, and within a view by one pair of list commands, `list.next` and `list.previous`, which move through the list in front: the palette's, an open overlay's, the focused panel's, or the focused shell region's items. J and K and the arrows run them, as do Ctrl N and P while typing or in an overlay, and Ctrl J and K under a layer. A view gives them its list through the plugin API (`03-plugins.md`).
- An optional vim layer adds modal navigation in lists and trees. The editor's vim keys are separate (see `07-editor-files-terminal.md`).
- Anything reachable with the mouse is reachable with the keyboard; this is a release criterion for each panel.

## Leader menu

Lands in: M3.

A menu of key sequences, like which-key in LazyVim (`docs/decisions/0054-leader-menu.md`). The leader key opens it, then single keys pressed one after another walk down to a command: Space, G, S. Keys are pressed in turn, never held together.

**Opening**

- The leader is Space by default, the `keyboard.leader` setting. It opens the menu where keys are not text: on a panel, a shell region, a parked field, the settings screen, a terminal in normal mode (`07-editor-files-terminal.md`), and the editor in a read-only file or while vim is in normal or visual mode with no command half typed. It types where text goes, goes to the program in a terminal in insert mode, and toggles a focused checkbox or radio button. On a focused button the menu wins, and Enter presses the button.
- Alt Space opens it from anywhere under no palette or overlay, a text field, the editor and the terminal included. It is in `keyboard.editorAppKeys` and `keyboard.terminalAppKeys`.
- The menu shows on the key press, with no delay. Keys typed faster than it draws still count. A held key's repeats are ignored.
- Both keys run the command Show leader menu, which the palette lists and `keybindings.json` can bind.

**In the menu**

- It is a layer (see Layers) that leaves focus where it was, so a command runs in the context the menu opened in.
- It lists what the next key can be: commands first, then groups, each sorted by key with a lower-case letter before its capital. A row has the key, an arrow, an icon and a name: the command's title, or `+` and the group's name. A group no one named shows `+` and its number of keys.
- It lists only what can run from where it opened, by the rules of a single key (`when` conditions, panel scope, precedence), and no empty group. A panel's own sequences therefore show only while that panel is focused.
- A command's key closes the menu and runs it. A group's key shows the group, with the keys typed so far as the title. A key the list does not have does nothing.
- Escape closes it and Backspace goes up a level, closing it from the top. Ctrl D and Ctrl U scroll. A click on a row does what its key does; a click outside, the window losing focus and a change of worktree close it.

**Names and icons**

- A command's icon is its own, or else its panel's, or else its group's.
- A group has a name, an icon and a tone, one of the tone tokens, which colours its icon and the icons of the commands in it. The app declares the groups below; a plugin binds under them or declares more (`03-plugins.md`).

**Default keys**

Each follows the leader. A capital is the letter with Shift. A panel's own keys show only while it is focused, where the table says so; every other key shows wherever its command can run.

| Keys | Does |
| --- | --- |
| Space | Go to file |
| / | Search in files |
| ; | Show all commands |
| , | Switch chat |
| e | Go to Files panel |
| backquote | Focus terminal |

| Group | Keys |
| --- | --- |
| a agent | n new chat, s switch chat, i write a message, m model, e thinking effort, o mode, f attach files, t expand or fold thinking, x stop the turn, r restart the agent |
| b buffer (editor tabs) | n next, p previous, d close, u reopen closed, k keep open |
| c code (editor) | m Markdown read view or SVG image, o table of contents; in the merge view: n next conflict, p previous, h take current, l take incoming, b take both, r mark resolved |
| d debug | d go to panel, l filter by level, s by source, w by worktree |
| f file | f go to file, s save; in the files panel: n new, r rename, d delete, / filter, i show ignored |
| g git | g go to panel, h go to the graph, a stage all; in the graph: i the commit's card, y copy its hash, w open it on the web, b this branch or all, f fetch; in the git panel: s stage or unstage, x discard, c commit, m generate the message, t list or tree, f fetch, p publish, push or pull, u update from the default branch, M merge a branch, R rebase onto one, z stash, v mark resolved, r resolve with agent, o continue, q abort |
| l layout | a add panel, g go to panel, s then h j k l add a panel on that side; h j k l focus; H J K L resize; n next tab, p previous tab; z full screen, x close panel |
| m MCP and skills | m go to panel, r read again, l choose where to switch |
| p project | a add, d remove from the list, s search |
| r review | r go to panel, a annotate the selected lines, s send the open annotations; in the review panel: e edit, x resolve or reopen, d delete |
| s search | s in files, p projects, c commands |
| t terminal | t focus, n new, x close, j next, k previous, y copy selection |
| u app | s open or close settings, t select a theme, m left menu |
| v views | 1 to 9 show a view, n new, r rename, c duplicate, d delete, u undo deleting, [ and ] move, 0 reset layout |
| w worktree | n new, b new from branch, f finish, o reopen settled, d mark done or not done, m permission mode, a next that needs attention, j next, k previous |
| x extensions | for plugins that fit no other group; h say hello (dev) |

Kept free for later milestones: the groups i issues and pull requests (M4), o workflows and n notifications (M5).

## Theming

Lands in: M1 for tokens and the yaa theme; M3 for the built-in themes and switching them; M6 for yaa's light theme, the OS setting and user themes; VS Code theme import: Later.

One theme restyles the whole app: shell, panels, Monaco, code blocks in chat, diffs and the terminal.

- **Tokens:** all styling reads semantic CSS variables generated from `docs/design/tokens.json`: surfaces, text, borders, accent, focus, the worktree state colors (idle, running, attention, error, done), diff added, removed and changed, plus radius, spacing, sizes, font family and sizes, and density. Tailwind's theme maps to these variables, so components use semantic utilities such as `bg-surface` and never raw palette colors.
- **How tokens reach the app:** `pnpm run tokens` writes `packages/ui/theme.css`, a Tailwind `@theme static` block, and `packages/ui/tokens.ts`, the `TokenName` type; `check:tokens` fails when they are out of date. Each group lands in the Tailwind namespace that makes its utilities: colors in `--color-*` (`bg-surface`, `text-text-soft`, `bg-state-running`), font sizes in `--text-*`, line heights in `--leading-*`, radii in `--radius-*`, shadows in `--shadow-*`, and both space and size in `--spacing-*` (`p-2`, `p-0.5`, `h-row`); camelCase keys become kebab-case and a dot becomes `_`. Every variable is emitted, so plugin styles can read any token with `var()`. Tailwind's default theme is not loaded, so palette colors and off-scale sizes have no utilities. Density is left out until a second density ships.
- **Theme file:** JSON with a kind (light or dark) and token values in the shape of `docs/design/tokens.json`, the 16-color terminal palette among them; the editor, code blocks, diffs and the terminal take their colors from those tokens. Missing tokens fall back to the base theme, yaa's, so a theme can be a short list of overrides. A user's theme file also declares its name (M6).
- **Built-ins:** yaa (the default, dark), Ayu Dark, Catppuccin Latte (light), Frappé, Macchiato and Mocha, Everforest Dark, Gruvbox Dark, One Dark Pro, Rosé Pine and Tokyo Night (`docs/decisions/0067-built-in-themes.md`). yaa's own light theme and a setting to follow the operating system come in M6.
- **Switching:** the `appearance.theme` setting, one for the whole app, with a list on the Appearance page. The command Select theme (Space, U, T) lists the themes with their kind in the palette, the current one selected; the app wears each theme as it is selected, Enter saves it, and Escape or a click outside brings the saved one back.
- **Loading:** a theme is applied at runtime by setting its variables on the root element, with no restart. In M6, themes also come from a user themes folder, optionally per project, and from plugins through a `themes` contribution point.
- **Appearance settings** (M3) override tokens over the theme, set on the root element as they change (`docs/decisions/0048-settings-screen.md`): a custom accent, switched on and off apart from its colour, from which `accentSoft` and `focus` are mixed over the theme's `surface`; text size, from 85 to 120%, scaling the `text` tokens and the `leading` tokens that are lengths; the interface and code fonts, each before the theme's as a fallback; panel spacing from 0 to 24px, with a hairline between panels at 0; panel rounding from 0 to 16px; the focus edge as a border or a top line; and the left menu's width. The dock grid reads the gap again when it changes, and the editor and terminal take the tokens again.
- **Rule for plugins:** plugin UI uses tokens only. The design system exports the token names as types, so a misspelled token fails the typecheck.
- **Later:** VS Code color themes as an import source. Shiki reads that format; Monaco needs a conversion step, to be checked.
