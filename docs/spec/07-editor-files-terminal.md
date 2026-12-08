<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Editor, files and terminal

Lands in: M3.

**Editor**

- Monaco, themed from the tokens, with language services for JSON only (`docs/decisions/0030-editor-monaco.md`). Highlighting comes from the TextMate grammars chat uses, among them Svelte, Vue, Astro, TSX, JSX and TOML; JSON is highlighted by its service, and a language without such a grammar by Monaco (`docs/decisions/0056-textmate-highlighting.md`). Monaco takes text only: a file that is not UTF-8, or over 10 MB, does not open in it.
- A PNG, JPEG, GIF, WebP or AVIF file of at most 10 MB opens as its image, fitted into the panel and never enlarged, and follows the file on disk. The image zooms from fit up to 3200% and pans: Ctrl wheel or a trackpad pinch zooms around the pointer; dragging, or the wheel while the image overflows, pans. Image keys, which a text field does not take: `+` and `-` zoom, `0` fits, `1` shows 100%, and `H`, `J`, `K` and `L` pan while the image overflows the panel. Double-click toggles between fit and 100%. A small overlay shows the zoom level with Fit and 100% buttons. Above 400% pixels are drawn as squares. Each image opens fitted, and a file that changes on disk keeps its zoom. An SVG opens as the image its current text draws, unsaved edits included, and Ctrl Shift V or the icon ribbon switches to editing it; opening it at a line edits it.
- A Markdown file has an icon ribbon below the header. Ctrl Shift V switches between editing and a read view of the current text, including unsaved edits; Ctrl Alt O shows or hides the read view's table of contents. The read view sets its text as the chat does, in a centred column of the same width (`docs/design/ui.md`). Text wraps at the column edge, including long words, paths and inline code in table cells. Code blocks keep their lines and scroll horizontally inside the block. Both are editor commands. Files start in edit view; each open tab keeps its view and outline choice while the panel stays open. The outline links to headings. In Markdown read views and Markdown artifacts, `J`, `K`, arrow keys, `Ctrl D`, `Ctrl U`, `PageDown`, `PageUp`, `G G` (`Home`), `Shift G` (`End`) and `H`/`L` (between the reading pane and outline) scroll and navigate via `navScroll` without resetting scroll position on focus arrival or typing into the hidden editor. Local images and file links resolve relative to the document and stay inside the worktree. Mermaid code blocks render as diagrams. Remote HTTPS images load only after approval for the open document, which warns that hosts and redirect hosts can see the user's IP address; approval is not saved. Raw HTML is shown as text.
- An agent's artifact (`05-agents-chat.md`, lands in M3 step 19) opens in a read-only tab named by its title, with its version from 2 on; one tab per artifact, which a new version replaces. By the file's extension: an HTML page runs in a sandboxed frame, offline, where a web link opens in the browser; an image, a video and a PDF show as the browser shows them; Markdown, a Mermaid diagram and other text show in the read view, the text as code; an office document, an archive or a program shows only that yaa cannot show it (`docs/decisions/0109-artifacts.md`).
- Tabs per worktree, in the panel's header: a reusable preview tab, in italics, and tabs that stay. A tab stays once its file is edited, on a double click, or by the Keep editor tab open command. Close other editor tabs closes the others that have no unsaved text. Unsaved text shows as a dot on the tab. Tabs that do not fit move by whole tabs (`01-ui-layout-theming.md`), or with the `editor.wrapTabs` setting wrap into rows.
- Keys: Ctrl S saves; Ctrl Tab or Ctrl PageDown and Ctrl Shift Tab or Ctrl PageUp go to the next and previous tab, as Shift L and H do where keys are not text: in vim's normal and visual mode, a read-only file and the Markdown read view. With fewer than two files open, Shift H and L go to the group's panels. Ctrl W closes the tab, and the panel once no tab is open; Ctrl Shift T reopens the last closed tab; Ctrl P opens Go to file (see below). Closing a tab with unsaved text asks to save, discard or cancel.
- Closing a tab detaches its text from the editor, diff, merge and read views before releasing the model. A diff stops showing the previous tab's models while the next tab's texts load; background updates cannot reattach a closed file's model.
- Saving writes only over the version the text was made from. A file that changes on disk reloads when nothing is unsaved; otherwise the editor offers to overwrite it or discard the unsaved text. A deleted file can be saved again.
- When the disk or git changes, text that stayed the same is left alone. Changed text is edited in place, only where it differs, so a file, a diff and the merge view keep their scroll position, and the cursor, selection and folds outside the changed text stay.
- Tabs and unsaved text are kept in plugin storage, so both come back after the panel closes or the app restarts.
- Files open from the files panel and, from the chat's rendering in M2, from file paths in chat, at the line given. Whoever opens a file may name a line, a column and a length: the editor selects that much, centred, and a Markdown file in its read view switches to editing. A click previews and leaves focus where it is; Enter and a double click move into the editor, and a double click keeps the tab.
- Diffs open as tabs too, of uncommitted changes and of what a commit or stash did to a file, the latter read-only and without annotations. Vim keys work on both sides, each with its own status line; on a read-only side they move, search and yank, enter no insert mode, and change neither the text nor the registers (`docs/decisions/0073-vim-keys-in-read-only-text.md`). Each diff opens in normal mode.
- A conflicted file opens in the merge view: two read-only editors with the sides, named by branch, with the common ancestor between them on a button, above the file's own text with git's conflict markers. Each conflict is coloured and has buttons to take either side or both in either order. A toolbar counts the conflicts, moves between them, asks the agent, and marks the file resolved, which saves it and is refused while markers remain. In a narrow panel only the file's text shows. A conflict without two texts, as when one side deleted the file or it is binary, offers the choice of side instead. The commands are in the leader menu's code group.
- Plugins can add decorations, gutter actions and widgets, and commands scoped to the editor.
- Vim keys are on by default, from monaco-vim (`docs/decisions/0031-editor-vim-keys.md`): a status line under the text shows the mode and takes what is typed after / and :, and :w saves. Monaco and vim get every key but those in `keyboard.editorAppKeys` (`01-ui-layout-theming.md`), so of the Ctrl keys vim uses, B, H, J, K, L, P, S and W go to the app and the rest to vim. Ctrl B toggles the left menu from the editor, in normal and insert mode; taking it out of `keyboard.editorAppKeys` gives it back to vim (page up). The `editor.vim` setting turns them and the status line off. In normal and visual mode, with no command half typed, and in the code of a read-only editor without vim keys, the leader opens the leader menu and the keys in `keyboard.editorNormalKeys` go to the app instead of reaching the editor (`01-ui-layout-theming.md`), so Shift H and L switch tabs rather than moving to the top and bottom of the screen; taking them out of the setting gives them back to vim.
- Line numbers count from the cursor's line by default, which shows its own number, so vim counts such as 5j read off the gutter; the `editor.lineNumbers` setting switches to absolute numbers or none.
- The editor's settings page (`11-platform-services.md`) sets its font (empty follows the app's code font), font size, line height, ligatures, line wrap (at the panel edge by default; off, or at a column, are the other choices) and its column, line numbers, whitespace, whether tabs wrap, the current line's highlight, minimap, sticky scroll, indent guides, coloured bracket pairs, scrolling past the last line, indentation (detected, tab size, spaces), the cursor's style, blinking and movement, smooth scrolling and vim keys. A change applies to open editors at once.

**File path matching**

Go to file, the files filter and chat's file mentions rank paths the same way. The typed characters must appear in order in the path, case and spaces ignored. Best first: the file name, with or without its extension; the start of the name; an unbroken piece of the name; of the path; characters spread over the name; over the path. Among spread matches, runs and word starts (after `/`, `.`, `-`, `_`, a space or a capital) rank higher. Equals go shorter path first.

**Go to file**

A popup over the active worktree, part of the editor plugin, laid out as Text search below.

- Ctrl P, or Go to file in the palette, opens it whenever a worktree's grid is on screen. Escape or a click on the backdrop closes it.
- It opens with an empty field, which keeps focus, and lists every file git knows of, ignored ones left out. Typing ranks them by File path matching above. The counter beside the field says how many match.
- One row per file: file icon, name, then its folder, with the matched characters highlighted. The list is virtualized, the first row is selected after each change, and the selected row stays in view.
- Toggles beside the field, marked while on and kept per worktree in plugin storage:

| Toggle | Key | Default |
| --- | --- | --- |
| Hidden files | Alt H | on |
| Ignored files | Alt I | off |

- A file is hidden when its name, or a folder's on its path, starts with a dot. Ignored files are listed one by one, at most 100,000, those nearest the worktree's folder first; with more, a line says some are left out.
- The preview, as in Text search, shows the selected file from its start.
- Arrow down, Ctrl J or Ctrl N and Arrow up, Ctrl K or Ctrl P move the selection, wrapping. Enter or a double click closes the popup and opens the file in the editor; a click selects. Ctrl D and Ctrl U scroll the preview half a page.

**Text search**

A popup over the active worktree, part of the editor plugin, which owns Monaco (`03-plugins.md`, Overlays; look in `docs/design/ui.md`). It adds no panel.

- Ctrl Shift S, or Search in files in the palette, opens it whenever a worktree's grid is on screen, with focus anywhere, Monaco and the terminal included. Escape or a click on the backdrop closes it and gives focus back to where it was.
- The popup opens with focus in the search field. Enter moves it to the matches, where J and K move the selection and typing does nothing; I or / moves it back. Clicking a row, a toggle or the preview leaves focus where it is. With no matches, focus stays in or returns to the field.
- Results follow typing after 50 ms; an empty field shows none. A new query cancels the search before it, and old results stay on screen until the first matches of the new one arrive. Core sends matches in batches while ripgrep runs (every 100 matches, or 50 ms after the first of a batch), so they show in the order found, then the whole result replaces them, sorted. The selection stays at the first row, or the kept match, unless it was moved meanwhile, and then follows the match it was on.
- The query is literal text with smart case: all lower case matches any case, a capital makes the search case-sensitive. Toggles beside the field, marked while on:

| Toggle | Key | Default |
| --- | --- | --- |
| Match case | Alt C | off (smart case) |
| Whole word | Alt W | off |
| Regular expression | Alt R | off |
| Hidden files | Alt H | on |
| Ignored files | Alt I | off |

- The search reads the disk through ripgrep, so unsaved editor text is not found. `.git` is never searched, binary files and files over 10 MB (which the editor does not open) are skipped, links are not followed, and a line or path that is not UTF-8 is left out. Multiline search is not offered.
- At most 2,000 matching lines; with more, the counter beside the field reads `2000+`. An invalid regular expression shows ripgrep's message in place of the results, as does a search that fails or takes more than 10 seconds. Files ripgrep cannot read are left out and logged when others match; when none does, its message shows.
- One row per matching line, sorted by path and line: file icon, path with its middle folders cut to `…` when long, `:line:column` of the first match, then the line in the mono font with its matches highlighted (the first 1,000 of them). A row never wraps. A line whose first match is far in starts shortly before it, so the match shows, and a long line is cut to an excerpt around it. No matches shows "No matches". The list is virtualized.
- The first row is selected after each new result, and the selected row stays in view. A click selects a row.
- The preview sits beside the results inside the same popup, headed by the file icon, name and folder, and shows the selected match's file in a read-only Monaco editor with the app theme and the editor's settings, but absolute line numbers, no minimap, no wrapping and no vim keys. Every match of that file in the results is highlighted, the selected line more strongly, and that line is scrolled to the centre on each change of selection. A file that is gone, binary or too large says so. When the window is narrow, the preview hides and only the results show.
- Keys while it is open:

| Key | Does |
| --- | --- |
| Arrow down, Ctrl J, Ctrl N; J in the matches | next match, wrapping |
| Arrow up, Ctrl K, Ctrl P; K in the matches | previous match, wrapping |
| Enter in the field | move to the matches |
| Enter in the matches, or a double click | close, open the file in a kept editor tab with the match selected, focus the editor |
| I or / in the matches | back to the field |
| Ctrl D, Ctrl U | scroll the preview half a page down, up |
| Alt C, W, R, H, I | toggles |
| Escape | close |

- The query, the toggles and the selected match are kept per worktree in plugin storage, as they change. Reopening shows them with the query selected, so typing replaces it, runs the search again, and selects the same path and line if it is still there.

**Files panel**

- A tree of the active worktree, folders first, with vertical indent guide lines under expanded folders and navigable with arrow or vim keys: Down or J and Up or K move, Right or L expands a folder and then steps into it, Left or H collapses it or steps out, and Enter opens: a folder expands or collapses, a file opens in the editor (see Editor above). Folders show only their chevron by default; `files.showFolderIcons` on the Files settings page adds a folder icon beside it.
- Sticky folders, as in VS Code: when an open folder's row scrolls off the top while some of its contents are still in view, a copy of the row stays at the top, below the rows of the folders it sits in. At most 7 are held, and never more than half the list's height. As a folder's last row scrolls up, its held row moves up with it. Clicking a held folder closes it and leaves its own row where the held one was. A row that takes focus scrolls clear of the held ones.
- The panel has no toolbar. A filter field, hidden until F or / shows and focuses it, narrows the tree to the files whose path matches, by File path matching above, as a flat list of at most 100, best first, each with its name, then its folder, and what matched highlighted. Enter or Down moves to the matches. Escape parks the field with the matches still shown, so J and K move through them, and a second Escape clears and hides it. Leaving the field empty hides it too. `files.alwaysShowFilter` on the Files settings page (off by default) keeps the field shown, and Escape then only clears it.
- The file list comes from `git ls-files` plus untracked files and is kept fresh by a file watcher (`docs/decisions/0029-worktree-plugin-api.md`, `docs/decisions/0052-views-ask-core-for-worktrees.md`), so large repositories list quickly and ignored files stay hidden unless toggled on with `.`. Folders with no files in them, which git does not list on its own, show too. An ignored folder, a submodule, a repository inside the worktree and a folder with no files are read when expanded, and the filter finds only the files read so far.
- The tree follows the editor: when it comes to show another file, or focus moves into it, the folders on the file's path expand, its row is selected and scrolled to the middle, or as near as the tree's ends let it, and focus stays where it was. A row clicked in the tree stays where it is until the tree is scrolled. A files panel that is hidden or opened later does so once it shows. An ignored file is followed only while ignored files show, and a filtered list stays as it is until the filter is cleared.
- Files carry git status decorations: M modified, A added, R renamed, U untracked, ! conflicted. A folder with changes in it has a dot, coloured as VS Code colours the folder, by the change in it that comes first in this order: conflicted, deleted, modified, renamed, added, untracked. Deleted files are not listed.
- New file or folder (N), rename (R or F2) and delete (D or Delete) are in the palette and the leader menu. Y copies the selected row's path in the worktree and Shift Y its full path, as in the git panel. New and rename ask for the path in the worktree, so a rename can move; a new path that ends with `/` makes a folder, and the button says whether a file or a folder will be made; folders the path needs are made. Delete asks for confirmation and removes a folder with everything in it. Nothing is written over, and a path that leaves the worktree or touches `.git` is refused. Once the change is done focus goes to the list, unless the user moved it elsewhere while the change ran.

**Terminal**

- Terminals open from the palette or a key, as tabs in the terminal panel's header, one or more per worktree, each running the user's shell (`$SHELL`, or `/bin/sh`) with the worktree as its first directory. A tab shows the program in the foreground, and the folder when that is not the worktree's. A shell gets the app's environment without Electron's and yaa's own variables, with `TERM=xterm-256color`, `COLORTERM=truecolor`, `TERM_PROGRAM=yaa` and `YAA_WORKTREE_INDEX` (see `02-worktrees.md`).
- A panel that opens with no terminal makes one. A terminal closes with its tab, by command, or when its shell exits; closing it ends its program without asking. Closing the panel, or switching worktrees, leaves the terminals running. Finishing a worktree or removing its project ends them.
- Keys: Ctrl backquote goes to the terminal and Ctrl Shift backquote opens a new one, both going to the panel, in whichever view has it; Ctrl PageDown and Ctrl PageUp go to the next and previous terminal; Ctrl Shift W closes it; Ctrl Shift C copies the selection and Ctrl Shift V pastes. Clear terminal, from the palette or its context menu, clears the scrollback. In insert mode every other key goes to its program, except the ones the app keeps (see Keyboard model in `01-ui-layout-theming.md`).
- A focused terminal is in insert mode or normal mode, as a text field is edited or parked:
  - In normal mode no key reaches the program and every key acts as it would on any panel, the leader included. The `inputFocus` context key does not hold, and the cursor is hollow.
  - Focus landing on the terminal by a focus or tab key is in normal mode. Enter or I goes to insert mode, as does a click. Focus terminal, New terminal and a command that shows a terminal to type in, such as sign-in, start in insert mode.
  - Escape leaves insert mode and does not reach the program. Shift Escape sends the program an Escape and stays in insert mode (`docs/decisions/0055-terminal-escape.md`).
- Core owns the PTYs, so they keep running when the user switches worktrees or the plugin host restarts. The panel renders with xterm.js and its WebGL addon, drawing without WebGL where there is none; core runs the PTYs with node-pty. Both sit behind one terminal interface in the plugin API (see `03-plugins.md`), so the emulator can change later. Ghostty's libghostty-vt was evaluated and deferred until a maintained browser renderer exists on its 1.x ABI (`docs/decisions/0017-terminal-xterm-first.md`).
- Core keeps a headless mirror of each terminal with the same engine, so a reloaded renderer or a second window re-attaches to the current screen and the last 5000 lines of scrollback. The mirror answers a program's queries while no view is attached.
- Core also opens terminals that run a worktree's setup and teardown and an agent's login command instead of a shell. While a task command runs, input reaches it and Ctrl C cancels it. Once a worktree's setup ends, whether it succeeded or failed, its terminal keeps its screen and hands over to the user's shell in the worktree's folder and becomes a normal terminal from then on, unless stopped by settling, finishing, closing the terminal or quitting (`docs/decisions/0093-setup-terminal-hands-over-to-shell.md`). Teardown and sign-in terminals keep their screen until closed, do not outlive the app, and stay on a settled worktree.
- A program that writes faster than its output is shown is paused, and resumed once the views and the mirror have caught up (`docs/decisions/0033-terminal-flow-and-input.md`).
- The terminals of a worktree and each one's working directory are stored, so after a restart they open there with a new shell and an empty screen; a directory that is gone gives way to the worktree's folder. The directory is read from `/proc`, so a system without it opens them in the worktree's folder.
- Character widths follow Unicode 11. Input methods work; the Kitty keyboard protocol is not supported. Nerd Font icons come from a bundled font (see `12-stack-packaging.md`); other characters Geist Mono lacks, such as CJK and emoji, come from the system's fonts.
- Terminal colors come from the active theme's palette.
- The terminal's settings page sets its font (empty follows the app's code font), font size, line height, letter spacing, cursor style and blinking; a change applies to open terminals at once.
