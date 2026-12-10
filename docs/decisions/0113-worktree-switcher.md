# 0113 The worktree switcher, and a project switcher beside it

Status: decided, 2026-12-07. Issue #200. Extends `0028-worktree-state-sources.md` and `0101-unread-replies.md`.

Context: the left menu shows each worktree's state, but only while it is open, and a folded project hides its worktrees. Alt A jumps to the next worktree that needs attention without saying where or why. Nothing answered "what is waiting on me, across all my projects?", and there was no quick way back to the worktree you just left or to another project's overview.

Decision:
- One overlay, Switch worktree, is both the inbox and the switcher. It lists every worktree in use, in all projects: what waits on you first, then what runs, then the rest by your last visit, and last, dimmed and without a number, the one you are in, so the list answers where you are too. With about ten active worktrees, sorting is enough.
- **Waiting on you** means Needs attention, Error and Unread reply; only these sort first and count in the rail badge, the footer and a folded project's badge. Ready to finish keeps its glyph, colour and label and sorts with the rest by your last visit.
- The overlay is a layer of the app, as the palette is, not the palette's item list: rows, number keys and the hidden filter don't fit that list. It shares the palette's fuzzy matching only.
- One line per row, in fixed columns: number, state, project, branch, reason, age. The groups follow one another with no headers and no rule between them; the state icons tell them apart.
- No filter at first: Enter opens the first row and 1 to 9 open a row. `/` shows a filter that matches project and branch only, not the reason, so a typed branch name finds the branch and not a message that mentions it.
- The same overlay switches projects: Switch project lists each project's overview, ordered by its most urgent worktree, whose branch and reason it shows, with the project you are in last.
- Keys follow the leader menu's groups: `w w` opens Switch worktree and `p p` opens Switch project, doubling the group's letter for its main thing, as `g g` and `t t` do. A separate "quick switch" group (`q w`, `q p`, `q s`) was rejected: it takes as many keys and splits the worktree and project keys over two groups. Sections already have `tab g` and `tab tab`.
- Alt W opens Switch worktree from anywhere. The editor's search keeps Alt W for Whole word, because an open overlay owns the keyboard (`0044-overlays.md`).
- Core sends with each worktree's state when it began and what it is about: the oldest waiting request (a permission request or a question, now told apart), the failure, the start of the unread reply, the running tool, or the merged request. The request's text, the reply's start and the merge are logged, cut short; the running tool is folded in without being logged, since tools come and go many times a turn.
- Core stores when each worktree was last opened, from the place the window saves, with no backfill.

Rejected: an inbox beside a switcher, as in Slack, Linear and GitHub, which pays off with hundreds of items, not ten; the palette's list; a "this project only" switch; a filter open from the start; two-line rows; changed-line counts, chat names and the header's counts, tried in the mockup and dropped as noise; group headers; Ready to finish counting as waiting, since it is a state you see, not one you are asked to act on.

Consequences: a migration fills the new event fields of rows already stored (an empty request text, reply and reason), so old requests and replies show no reason. The header's path becomes a button that opens the switcher of what it shows. Answering a request from the list, a peek pane and OS notifications are later work.
