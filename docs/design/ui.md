# UI design language

Authority: this file and `tokens.json` win over the mockups. Mockups are a guide.

## Principles
- **Chill**: clean, quiet, nothing competing for focus. Sleek with a little style, not in your face.
- **Layers, not outlines**: parts of the window differ by surface colour (see Surfaces). Hairlines only where two areas of the same surface meet, such as under a panel header.
- **Panels**: separated by narrow gaps on the lighter grid, the workspace they sit in. Panels have rounded corners and no heavy padding.
- **No AI-slop tells**: no coloured left borders on items or buttons, no decorative gradients or glow. Selection is a quiet tint.
- **Icons over text** for actions (settings, close, add, more). Text only where an icon would be ambiguous. Icon set: `@lucide/svelte`. File icons, in the files tree, git panel, search and the editor's tabs, come from the Catppuccin set (`@iconify-json/catppuccin`) by name and extension through `FileIcon` in `packages/ui`, in the `fileIcon` colours, the set's own unless a theme sets them or `appearance.monoFileIcons` maps them to `textMuted`; the set loads as its own chunk when the first file icon draws, and a file it has no icon for gets lucide's file icon.
- **Font**: Geist Sans and Geist Mono (OFL). Panel titles are medium (500), the wordmark semibold (600). No light or thin weights: at 13 to 16px on a dark surface they lose contrast.
- **Themes**: the default is yaa's own dark theme (`docs/decisions/0025-own-dark-theme.md`): cool neutral surfaces and text, and a periwinkle accent that is none of the state colours. The other built-in themes (`docs/decisions/0067-built-in-themes.md`) set the same tokens from their palettes, so every rule here holds for them by token. A light theme steps its surfaces the same way, with a softer `overlay` shadow.
- **Keyboard first**: everything reachable by keys; the command palette is opened by key, there is no search bar in the header.
- **Cursor**: anything that acts on a click shows the pointer; sashes show the resize cursor.

## Surfaces
Each part of the window has its own colour token, so a theme can tune it alone. The left navigation column (brand row, rail and drawer) and the footer (`chrome`) anchor the window edges; the content header (`surface`) sits over the `grid` workspace beside the navigation column (`docs/decisions/0026-lighter-grid.md`). Panels are `surface` cards on the `grid` with header strips in the `menu` colour. Overlays and controls are lightest.

| Part | Token |
| --- | --- |
| Footer | `chrome` |
| Left navigation column (brand row, rail, drawer) and panel header strip | `menu`, `panelHeader` |
| Content header and panel content | `surface` |
| Panel header on hover | `panelHeaderHover` |
| The workspace behind the panels | `grid` |
| Inputs, buttons and key caps | `raised` |
| Palette and tooltips | `overlay`, with the `overlay` shadow and radius |
| Hover, pressed toggle and selected item | `hover`, `pressed`, `selection` |

Code is highlighted with the `syntax` colours: `keyword`, `string`, `number`, `comment` and `type`. The terminal draws on `surface` in `text`, with the 16 `terminal` colours as its palette, an `accent` cursor and a `selection` selection.

Lines: `border` for hairlines, `borderStrong` for inputs, key caps, overlays and the scrollbar. Text: `text` (primary), `textSoft` (secondary), `textMuted`. Accent: `accent` and `accentSoft`; `focus` for the focus edge.

## Spacing
- One inset, 12px (`space.3`), from the edge of every area to its content: header, menu items, panel header icon and panel content line up on it.
- 8px between an icon and its text (6px in the header, where the icon is a button with its own padding).
- Heights are on a 4px grid: header 40px, panel header 36px, footer 28px, buttons 26px. The persistent left rail is 44px (`size.rail`) wide.

## Layout
- The left navigation column (`menu`, hairline on its right edge) runs full height above the full-width `chrome` footer. Its `h-header` brand row has no bottom hairline so `menu` runs unbroken: when the drawer is open it shows the plain "yaa" wordmark (`space.3` inset, no mark) and the collapse-menu button at its right edge; when collapsed it shows only the centred 18px merge mark (`BrandMark`) above the `44px` (`size.rail`) rail.
- The persistent rail (`RailButton` in `packages/ui`) pins Projects and top plugin sections at the top, and bottom plugin sections and Settings at the bottom. Each button is a `railButton` square; the active section uses a `selection` tint over it, without a coloured left border; clicking the active rail button toggles the drawer when the section has one.
- The header (`surface`, hairline underneath) spans the content column only. When the drawer is hidden and the active section has a menu, it leads with the expand-menu button. Next come the active section's breadcrumbs at `md`: parent steps `textMuted` and normal weight, the open step `textSoft` and medium, 14px icons in the text's colour, and slashes in `borderStrong`. When the drawer is open, the breadcrumbs line up with the leftmost panel's content.
- The views end the header in Projects (or a plugin section's header controls do), the last as far from the window's edge as the panel gap at the start (`ViewButton` in `packages/ui`). Each is a button with its number in Geist Mono, at least `control` square, muted, the current one in `text` on `pressed`; a name beside the number is medium and cut off at `field`. The new view button is left of them and shows only while the views are pointed at or have focus, so nothing moves when it does.
- An empty view is one card with a dashed `borderStrong` edge on `surface`, centred: an icon in `accent` on `accentSoft`, the view's name at `heading`, a line saying what a view is for, the primary Add panel button, and a card per preset drawn as its columns of panels.
- A panel that opens beside another flashes once: an `accent` edge over a faint accent tint. While one is being picked, the same edge and tint, with its title, outline where it would go.
- Panel header: icon, medium title, add a panel beside it, full screen, close (x), on a strip in the left menu's colour, darker than the content, with a hairline under it and lighter while hovered. The buttons show while the header is hovered. Tab names never wrap (`nowrap`, truncate with ellipsis). The header's actions, full screen (lucide's maximize, minimize while full screen) and close, are `TabButton`s in `packages/ui`.
- Panels sharing a group show a strip of tabs like the editor's file tabs: icon and medium title, a hairline after each tab, the shown tab on the `surface` colour so it runs into the content, with a 2px line along its top, `accent` in the focused panel and `borderStrong` elsewhere, the others muted and `textSoft` under the pointer. A tab's close (`TabClose` in `packages/ui`, shared with the editor) shows on the shown tab and under the pointer. A panel with a header of its own, such as file tabs, shows it only while it is the shown one; hidden, it is an icon and title like any other.
- A full-screen panel is shown like a dialog: it lifts out of the grid to `modalInset` from the window's edges, with the overlay's radius, border and shadow, over the window dimmed as behind the palette. Its full-screen and close buttons stay in sight.
- A tab is at most `tab` wide; a longer name or folder ends in an ellipsis, the folder first. A strip too narrow for its tabs ends in two buttons, each `pager` wide, with a chevron and the number of tabs out of sight on that side, dimmed at none. Wrapped tabs share each row's width, in rows as high as the header parted by hairlines, at most five rows and under half the panel, and the panel's own buttons stay in the first.
- Closing: small x button; Ctrl+W closes the tab, then the panel. No hint text about it.
- The editor's header is its file tabs: file icon, name in Geist Mono, italic while a preview, and a dot for unsaved text that turns into the close button under the pointer.
- The terminal's header is its tabs: terminal icon, the running program in Geist Mono with the folder after it when that is not the worktree's, and a button for a new terminal after the last tab.
- **Focus must be obvious**: the focused panel has a brighter title. After a key moves focus, it also shows the focus edge, a border in the `focus` colour; a click or Escape hides the edge until a key moves focus again. Keys act on the focused panel. The edge's widths are the `focusTop` and `focusSide` tokens: 1px all round by default, or a line on top only with `focusSide` at 0, which the `appearance.focusEdge` setting chooses.
- Shortcuts are shown as key caps, one per key (`Kbd` in `packages/ui`), in tooltips and the palette.
- A tooltip shows only once the pointer moves over its control. Focus never opens one, whether a key or the app moved it, and neither does a control that appears under a resting pointer.
- Scrollbars are thin everywhere, in the `borderStrong` colour on a transparent track. The editor and diff view draw Monaco's own to look the same; the diff has no vertical one, since its overview ruler scrolls both sides.

## Settings screen
Settings is a bottom-pinned section in the left rail. Its drawer opens with a muted uppercase Settings heading, the search field, and the pages under muted uppercase App and Plugins headings, the current page a full-row `selection` tint. The page is one card on the grid, `surface`, with a centred column `settingsPage` wide: the page title at `title` size, its description in `textSoft`, then each group's title over a `menu`-coloured card whose rows are parted by hairlines. A row has the title in `text` and the description in `textMuted` at `sm`, and its control at the right; the reset icon shows left of the control only while the value is not the default. Text fields and selects are `field` wide, number and hex fields `shortField` wide with the unit inside. The switch is `accent` when on.

## Finder popups
Go to file and Search in files look alike. Each covers the window to `modalInset` from its edges, over the window dimmed as behind the palette, as two boxes of equal width with `panelGap` between them: `Pane` in `packages/ui`, an overlay box (`overlay` colour, radius and shadow, `borderStrong` line) with a title row `panelHeader` high over a hairline. The left one, titled Search or Go to file, has the toggles as icon buttons at the end of its title row, lit like a pressed panel icon while on; then the query after an `accent` `>`, in Geist Mono, with the number of matches muted at its end, over a hairline; then the rows, `row` high at `sm`, each after its file icon: in Search the path in `textSoft`, `:line:column` muted and the line in Geist Mono; in Go to file the name in `text` and its folder muted. What matched is in `accent` on `accentSoft`. The selected row is tinted `selection`, and edged with `focus` while the list holds focus. The right one has the file name as its title over the preview: matches on `accentSoft`, the selected line on `selection` and its matches on `focus`.

## Annotations
In the editor, annotated lines are tinted `accentSoft` with an `accent` dot in the gutter, and the line under the pointer shows an `accent` square with a `+` there. Under the lines sits a box, `raised` with a `borderStrong` line, with the state in its colour and the comment at `sm`: open in the attention colour, sent in running, resolved in done, stale in error. The comment box under the code names the file and lines in Geist Mono, muted. The review panel lists a card per annotation, the file and line in `accent` Geist Mono with the state at the right, its actions over the card's lower corner while pointed at, and the primary send button across the foot.

## Git panel and merge view
Mockups `GitSync.png` and `GitConflicts.png`. The branch line and the update line are `panelHeader` high over hairlines, branch names in Geist Mono. What git is stopped in sits at the top of the list as a card, `raised` with a `borderStrong` line, an attention triangle, the operation in medium, the commit muted in Geist Mono, then Continue (primary), Skip and Abort in equal columns. The foot has one primary button: Commit, or what there is to publish, push or pull. In the merge view the sides are headed by a square in the side's colour and its branch name; conflicting lines are tinted with the `diff.changed` colour on the current side and `diff.added` on the incoming one, `hover` for the common ancestor.

## Git graph
Mockup `GitGraph.png`. Rows are `control` high at `sm`, the lanes `2px` lines in `accent`, then the `tone` green, orange, purple and cyan. Branch chips are Geist Mono at `3xs` with a `borderStrong` line, the checked out one in `accent` on `accentSoft`. Author, age and hash are columns at `xs`, muted; the unfolded commit sits on `raised` under its row, which is tinted `selection`. The card is an overlay box beside its row.

## Command palette
An overlay with rounded corners and a shadow, over the window dimmed except while a step previews its selection, such as the theme picker. The query and the rows share one text edge; the selected row is a rounded `selection` tint. Each row shows the command's first key as key caps and its category.

## Leader menu
A box at the bottom right of the window, above the footer: `overlay` colour, radius and shadow, `borderStrong` line, `keyMenu` wide, as high as its rows up to the grid's height. No dimmed backdrop. A title row has the keys typed so far as key caps. Rows are `row` high in one column: the key in Geist Mono in `accent`, a muted arrow, a 14px icon in its tone, the command in `text` or the group in `textSoft` with a leading `+`. A foot row shows the keys to close, go back and, when the list overflows, scroll. It appears and goes without animation. The tones are `color.tone` tokens: blue, green, orange, red, purple, cyan and neutral (proposed).

## Project tree
Drawn as a **branch graph**: the project's trunk runs down from under its chevron and ends at the last worktree, and a tick leads from it to each worktree's node, which sits under the project's folder icon. A node has its state's colour. The main checkout's node is filled, as is a done worktree's; any other is an open ring. A worktree being created or finished pulses. Branch names are Geist Mono at `sm`, in `textSoft`, `text` when selected, and line up with the project name. Selection = tint `selection` across the full row, no side border. The footer shows the open worktree's state at its right, as a dot and its name in the state colour. Projects are 8px apart; hover actions (new worktree, remove, finish) are small icon buttons at the row's right edge that replace its detail while hovered. Below the graph, a muted Settled row (archive icon, count) folds the settled worktrees, which sit outside the graph in `textMuted`, aligned with the branch names, with reopen and remove as their hover actions.

## Reading text
Rendered markdown, in the chat and the editor's read view, is one style, `yaa-prose` in `packages/ui`: line height `leading.prose`, 12px between blocks and more above a heading, headings in semibold (`heading`, `title`, `lg`, then body size), inline code and quotes on `raised`, code blocks on `chrome` with a hairline. It sits in a column at most `size.reading` wide.

## Chat type
The chat is set a step below the rest of the app: text at `sm` with `leading.tight`, the agent's markdown at `leading.prose`, activity rows, strips and the composer's menu buttons at `2xs`, and figures and notes at `3xs`, with 12px icons beside them. At the composer's bottom right each figure (non-zero MCP servers and skills, and context) is an icon with its value 4px apart in tabular figures, 10px between figures, separated from the action buttons by a hairline. The chat header shows the active agent's icon and the chat's title, with its History menu and new-chat buttons hidden until the header is hovered, focused or its menu is open. Starting a new chat shows a centred `overlay` card (`keyMenu` wide, `borderStrong` line, `overlay` shadow) with `Menu`-style provider rows: official monochrome agent icon, title, subtitle and mono version.

## Chat transcript
What the user sent is a bubble at the right of the column: `selection` background, `radius.bubble` with the corner at its lower right `radius.control`, at most 80% of the column. The agent's text has no background.

## Chat activity
Rows are `row` high at `sm`, left aligned: a 14px icon in its kind's tone (thinking `purple`, search `blue`, MCP `cyan`, skill `orange`, change `green`, command `orange`), what it is in `textSoft` with the object in `text` or as a chip, then notes in `textMuted` after it, never at the far edge: the time it took, `+n -m` for a change, `failed` or `stopped`. A running call has a spinning arc in `running` in place of its icon. The chevron that opens details follows the notes. A folded group is a single `textMuted` line: chevron, "Worked for 48s", and what it did.

## Footer items
Plugins' items follow the footer's own information, `textMuted` like it, each a 12px icon and a short text. The usage chip reads "12.4K tokens · 5m 12s"; its tooltip gives the worktree's total as "10K in · 1.1M cached · 2.4K out · 5m 12s", then each provider and model over its own.

## Response usage
A line under the last message of a response in `textMuted` at `xs`, hidden until the response is pointed at, focused or opened: model, tokens, time and cost, separated by a dot, with a chevron that opens the tokens told apart. It never takes space from the text, since its place is kept.

## Composer (chat input)
- Context chips (files, issues), `@` autocomplete, `/` for commands and skills.
- Queued messages as strips joined to the top of the composer, `menu` coloured with a hairline, each with its first line, Steer now (where the agent takes it), change and remove. The prompt's placeholder says Enter queues and, where it steers, Ctrl+Enter steers. A steered message is a bubble with a muted line under it.
- Edited-files bar with a Review action: a strip joined to the composer's top as the queued messages are, above them, with the count, `+n -m` and a list that opens, a file icon and path on each row.
- While the agent works or waits, a muted line at `2xs` above it, with a spinning arc in `running`.
- Rounded (`radius.composer`) on `raised`, with a quiet resting border (brightened on hover and `focus` while focused) and a two-line minimum input height. Under the text: attach, a hairline, a menu button for each of permissions, mode, model and effort (a ghost button with its value and a chevron, whose menu opens upward from it as an overlay: the description under each value, the agent's note at its right, the current one checked), the non-zero counts of MCP servers and skills, the context meter ring, a hairline, and a rounded-square (`radius.control`) send button — dimmed while empty, `accent` when ready, a solid-square stop button while running, and both stop and queue when a follow-up is being written during a turn.
- Drafts survive switching worktrees.

## State colours
Idle (muted), Running (blue), Needs attention (amber), Error (red), Done (green). State is derived from events, never stored by hand. In the left menu a running worktree's node is a slowly turning arc over a faint ring, a little larger than the other nodes, still when the system asks for reduced motion.

## Brand
The mark is a lowercase **y** drawn as a git merge: a small filled node (main) and a larger open ring (a worktree), each on a branch line, joining at a point from which the stem bends down to the left. The ring's line starts on the ring instead of under it, so the ring stays open. Source: `docs/design/brand/mark.svg`. Wordmark "yaa" in Geist 600. Pronounced "ja". Name meaning: "yet another ADE". There are many like it, but this one is mine.

## Pull requests
Mockups `PullRequests.png` and `PullRequestsAround.png`. The words are the host's (pull request, merge request), from the connector's terms.

- **One colour per state, one shape per state.** A request's icon is `green` open, `textMuted` draft, `purple` merged, `red` closed, each its own lucide icon (`GitPullRequest`, `GitPullRequestDraft`, `GitMerge`, `GitPullRequestClosed`). A check is `CircleCheck` green, `CircleX` red, an arc spinning in `blue` while it runs, `CircleDashed` muted when queued, `CircleSlash` muted when skipped or cancelled, so colour is never the only sign. These are the `tone` colours; none of them is a worktree state colour.
- **Panel, in order:** the summary (icon, title on up to two lines, the host's state as a pill, then number and branches in Geist Mono at `xs`); three answers a user asks in turn, each an icon and a sentence under a muted uppercase label: Checks ("2 of 5 passed, 3 running"), Review ("Approved by Ann Visser") and Merge ("Ready", "Blocked", "Waiting for the checks", with the reason under it at `xs`); then the checks; then the foot.
- **Checks:** a heading with the count and a bar of 4px segments, one per job, in job colours. Jobs are `28px` rows: icon, name, duration in Geist Mono, an open button, grouped under their workflow's name when there is more than one. Failed jobs come first and open by themselves into a `raised` card with `borderStrong` line: how long it ran, the last lines of its log in Geist Mono on `chrome`, and Fix with agent (primary), Log and Open. A line under it says what Fix with agent sends. While the chat's turn runs the button is dimmed and the line says so.
- **Foot:** the same as the git panel's: one primary button, the others icon buttons. Create, Mark ready or Merge; Merge is dimmed with a line naming what it waits for. Merge asks in place, where the button was: a `Merge method` select showing the project's method, a line saying what happens, Cancel and Confirm. No dialog. Escape backs out of it.
- **Create:** title, description, Generate (a model writes both from the commits and the diff, a line says so), Into (the target branch in Geist Mono) and a Draft switch. An unpublished branch says it is published first, and the button says so too.
- **Overview panel:** rows `40px` high: request icon, title with number, author and branch under it, the review as an icon and words, the checks as an icon and count, and a button at the end: the worktree's name (opens it) or New worktree (checks the request's branch out into one). Open, Draft and Closed (merged ones too) toggles with their counts and a text filter lead; narrower than about `540px` the review and checks are icons alone and the button is its icon. The mockup's Mine toggle is not built: no connector reports the signed-in user's name yet.
- **Badges:** the worktree row in the left menu and the Worktrees panel show the request's icon in its colour with a 7px dot at its corner: `red` for a failing check, `blue` while they run, `green` when they passed. The node keeps the worktree's own state. In the Worktrees panel the cell is the number and the checks' state.
- **Footer chip:** a `20px` chip at the footer's right: request icon, number in Geist Mono, then the checks (spinner and `2/4`, `1 failed`, `5/5`). Resting the pointer shows an `overlay` card with the failed job first; a click opens the panel.
- **After a merge:** the panel shows the merged pill and one primary button, Finish worktree. The app also shows a card above the footer, in the leader menu's style, with Finish worktree and Not now; it stays until one is chosen and does not take the keyboard.
- **Signed out or no remote:** the panel is one centred card with an `accentSoft` icon, a sentence and Open Connectors, as the empty view is.

## Reviews (proposed)
Mockups `ReviewAgent.png` and `ReviewPanel.png`; behaviour in `docs/spec/14-review.md`.

- **Two signs per finding, never colour alone.** The weight is the row's icon: Must `OctagonAlert` in `red`, Could `Lightbulb` muted. The axis is an icon in its tone: Spec `Target` `blue`, Standards `Ruler` `cyan`, Correctness `Bug` `orange`, questions `MessageCircleQuestion` `purple`. None is a worktree state colour.
- **Authors** are 16px rounds in the card and the thread, never in the row: an agent's on `accentSoft` with its provider's monochrome icon, yours on `selection` with your initial, a reviewer's on `pressed` with theirs. An unread finding has a 5px `accent` dot at the row's left edge.
- **Spacing follows the Spacing section, not the mockups.** Every block in the panel, cards included, sits on the 12px inset on all four sides, top too; cards inside the list have 8px between them and the rows around them. An icon and the text after it share one centre line, 8px apart (6px at `xs`). The unread dot takes no room of its own: it sits in the row's left inset, centred on the row's height, 4px from the weight icon, and never in front of anything but a row.
- **Quiet by default.** A row shows what tells findings apart and nothing that is the same on most rows; anything acted on rarely is in a `⋯` menu; the full thread shows in one place only.
- **Panel, in order:** the head (request icon and title, the verdict as a pill: `green` looks good, `orange` needs changes, `blue` needs discussion and while reviewing, with a spinner; then whose change it is, number, issue key as a mono chip, base to head, files and lines at `xs`; the summary in `textSoft` on two lines); one row with the filter button (what shows, in words, with a chevron) and the group-by icon button at its end; the list; the foot.
- **Rows** are `30px`: weight icon, title cut off, place in Geist Mono at `3xs` muted, the axis icon when grouped by file, and replies as an icon and count when there are any. Groups are muted uppercase headings with an axis icon, or the file in Geist Mono when grouped by file. Dismissed and resolved rows are muted, a resolved title struck through in `borderStrong`.
- **The selected row unfolds** into a `raised` card with a `borderStrong` line: who and where at `xs`, the body at `sm` in `textSoft`, the excerpt or suggested change in Geist Mono on `chrome` with the anchored lines on a faint `accent` tint and changes in the diff colours, the thread under a hairline, the reply field on `surface` whose placeholder says where Enter sends it, then at most three buttons (Fix primary, Apply when there is a change, Dismiss ghost) and a `⋯` icon button at the end.
- **In the editor** a compact card sits under the anchored lines, which are tinted as annotations are: weight and title, the author rounds, the suggested change, the latest reply on one line with the count of the others, Fix, Ask and Dismiss, and the place in the open ones (`3 of 6`) with the key caps that step.
- **Start card:** a dashed `borderStrong` card in the panel, like the empty view: an `accentSoft` icon, a line on what happens, the references with switches, the base, agent, instructions with the three axes as chips, and a field for what to look at most. The primary Start review is at the foot, with a warning line in the attention colour when it applies.
- **Foot:** one primary button and a chevron button for its menu, as in the git and pull request panels: Send n to fix on your own branch, Publish review on someone else's.
- **Publishing** turns the rows into a checklist (a box before each title, ticked in `accent`) and asks in place at the foot: a segmented Comment, Approve and Request changes, with only Comment on your own request; the summary field; Generate; a line per destination (inline, in the summary) with why and a link-styled fix such as Push first; Cancel beside the primary button named for the choice.
- **The report** is `yaa-prose` in the editor's read view, in a tab with an `accent` document icon: title, place in Geist Mono, the verdict pill, the summary, then an `h2` per axis with its icon and an `h3` per finding headed by its weight, its place and state muted in Geist Mono.
- **Footer chip:** the review icon and the open count ("6 open"), beside the request's chip.
