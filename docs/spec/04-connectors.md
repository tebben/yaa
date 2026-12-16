## Connectors

Lands in: M4: GitHub, GitLab and Jira Cloud.

A connector gives the app and its plugins signed-in access to one service, so no plugin runs `gh` or calls Jira itself (`docs/decisions/0084-connectors-and-issue-trackers.md`). It is a plugin contribution: detection, sign-in state, a way to sign in, and a typed service that other plugins call through core.

- **Categories:** a connector serves one or more: source control (pull and merge requests, CI/CD state, merge), issue tracker (issues of a project), messages (chat channels and mailboxes, K4; see Messages) and files (a drive's folders; see Files).
- **Built-in:** GitHub through the `gh` CLI (source control and issues), GitLab through the `glab` CLI and `glab api` (`docs/decisions/0089-gitlab-connector-through-glab.md`; source control and issues), and Jira Cloud through its REST API (issues). Jira Data Center and GitHub Projects are out of scope.
- **Fake connector:** a dev-only connector, as the fake agent is a dev-only provider (`05-agents-chat.md`), serves both categories from scripted data: change requests whose CI jobs move from queued through running to passed or failed over time, review comments, and issues with comments and statuses, which it also creates and searches: a public repository, and a Jira site whose bug type needs a field the New issue form cannot show. The demo project uses it (`11-platform-services.md`), so every panel can be built, tried and smoke-tested without GitHub, GitLab or Jira.
- **Sign-in:** GitHub and GitLab reuse the CLI's own login; signing in runs `gh auth login` or `glab auth login` in a terminal, as an agent's sign-in does (`docs/decisions/0053-steps-and-sign-in-in-terminals.md`). Jira takes a site URL, an email and an API token, checked against the site before it is kept. Tokens live in the operating system keyring (`11-platform-services.md`).
- **Settings page:** a Connectors page lists every connector the loaded plugins contribute, grouped by category, each Connected (with the account and, for a CLI, its hosts), Signed out, Not installed or Not working (with what is wrong), with its version and a sign-in or sign-out button. It checks them when it opens, and one again by its button, as the Agents page does.
- **Polling:** there are no webhooks for a local app, so connectors poll. Core keeps one cache per repository and connector that every panel, chip and badge reads, so two views of the same request cost one call. Only what is on screen is polled: the open worktree's request fast while its checks run, the others slowly, with backoff on errors and when the service reports a rate limit. What may have changed is read again at once and then polled fast for two minutes, since the host takes a moment to show checks: after a change made from yaa (a push, creating, marking ready or merging a request) and when an agent's turn ends, for the worktree's project's request host and issue tracker, since the agent may have pushed, merged or commented itself. When a branch's request, read on its own, shows a new state, head or check result that the repository's list lacks, the list is read again, so the left menu's badge and Done on merge follow the panel within seconds (`06-git-review-pr.md`).

### Messages

Lands in: Knowledge base track, K4.

A messages connector gives the knowledge base and bots chat channels and mailboxes (`16-knowledge-base.md`, Sources and Bots), through `messages.channels`, `messages.threads` and `messages.reply` (`contracts/messages.ts`).

- **Shapes:** a channel has an id the connector keeps, a name such as `Engineering › General`, a kind (`chat` or `mail`) and whether it can reply. A thread is a channel post with its replies, or a mail; its messages oldest first, each with its author, Markdown text and time, and when the thread last changed. `messages.threads` gives the threads changed after a cursor that is the connector's own, least recently changed first, at most a limit, the cursor after them and whether more wait; with `recent` it gives none and the cursor of what the channel holds now, so a bot hears only what comes later.
- **Microsoft 365** (`plugins/microsoft365`): Teams channels and the Outlook inbox through Microsoft Graph. Sign-in uses the user's own app registration in Microsoft Entra (a public client with device code flow allowed): the form asks for its client id and, optionally, the tenant; yaa asks Microsoft for a device code and the Connectors page shows it with the sign-in page, Copy code, and when it expires, checking every 3 seconds until the user has signed in there. The refresh token goes in the keyring. Sign-in asks only for what a user may consent to (`User.Read`, `Team.ReadBasic.All`, `Channel.ReadBasic.All`, `ChannelMessage.Send`, `Mail.Read`, `Mail.Send`); reading channel messages takes a token for `ChannelMessage.Read.All`, which needs the tenant admin's consent. Without it, a channel's sync or a bot's listening fails with what to ask the admin for, and mail and replies go on working. A channel's threads are read newest first from Graph until the cursor, up to 10 pages of 50; the inbox by received time. Whether yaa should ship its own multi-tenant app registration is open (`docs/decisions/open-questions.md`).
- **IMAP mail** (`plugins/imap`): any mailbox over IMAP (`imapflow`, `mailparser`, both MIT), signed in with server, account and password (an app password where the provider asks), the password in the keyring. Read only: each mailbox is a channel that cannot reply, each mail a thread of one, opened read only so not even a mail's Seen flag changes; its cursor is the mailbox's UIDVALIDITY and the last UID, read again from the start when the server renumbers it.
- **Device sign-in** is part of the connector contract: a form sign-in may answer signed out with `device` (a code, the page, when it expires), which the Connectors page shows while it waits, with a running Waiting for you to sign in line; once the code expires it offers Get a new code, which opens the form again.
- The fake connector serves a scripted Fake Teams (Platform › General, Platform › Deploys and an Inbox) for the demo; a question arrives in General a minute after a bot starts listening there.

### Files

Lands in: Knowledge base track, step 12.

A files connector gives the knowledge base a drive's folders, so a space follows one as a folder source (`16-knowledge-base.md`, Sources), through `files.folders`, `files.list`, `files.read` and `files.settle` (`contracts/files.ts`).

- **Shapes:** a file has its node id, which stays while the file moves, its name, its path, its revision (changes with each edit), size and modified time. `files.folders` gives every folder path; `files.list` a folder's files, with or without subfolders; `files.read` one file's bytes; `files.settle` moves a file to a folder, which it makes when missing, or puts it in the drive's trash, only while the file is still at the revision given, and says whether it did.
- **Proton Drive** (`plugins/proton-drive`): through Proton's own `proton-drive` CLI (MIT; tested against its source at 0.9.0, not yet against a real account), so files stay end-to-end encrypted and are decrypted only on this computer. Detection runs `proton-drive --version`; signing in runs `proton-drive auth login` in a terminal, which opens Proton's sign-in in the browser and keeps the session in the system keyring, and signing out `proton-drive auth logout`. The account shows from `filesystem info /my-files`. Every call passes `--json`: `filesystem list` (one folder at a time, so subfolders are walked, and folders listed up to 2,000), `filesystem download` into a temporary folder that is removed after the read (`programs.runForFiles`, `03-plugins.md`), `filesystem info` to check the revision before `filesystem create-folder`, `filesystem move` or `filesystem trash`. The CLI cannot search, so search is the KB's after download.
- The fake connector serves a scripted Fake Drive: three daily notes with front matter in `/my-files/inbox/memory`, the newest changed five minutes before start, for the demo and the smoke test.

### Per-project configuration

Each project keeps its connector choices in the database until project settings land in M6 and take them over (`11-platform-services.md`). They are edited on the project's page in the settings screen, under Projects, where each project has one (`11-platform-services.md`):

- The issue tracker: none, or a connector with the issue-tracker category that can serve the project: the one for the host of its `origin` (GitHub issues for a GitHub remote, not GitLab's), and those that serve any repository, such as Jira. One per project. Choosing one adds its panel to the overview. A connector says which panels show its issues, `issuePanels` in its manifest: GitHub, GitLab and the fake connector share the issues plugin's; Jira has its own. Without a tracker the overview shows the issues plugin's panel, which offers a button per tracker the project can choose and Open project settings. A tracker may ask more of each project with `projectFields` in its manifest, kept with the project's choices as `<connector id>.<key>` (`docs/decisions/0091-jira-panels.md`): a text field, or with `kind: "choices"` a picker of the options its `issues.scope` lists, kept as one text separated by commas; a field marked `advanced`, such as a query that replaces the others, is folded under "Use a … instead" until opened or set.
- The tracker's row says what is wrong or who is signed in ("Connected as <account>"). A tracker that is not signed in shows its sign-in right under the row: its form with a Sign in button, its terminal command with Sign in in a terminal, or a Sign in button; the fields show once it is signed in. Under the fields, `issues.scope` says how many open issues they select ("N open issues found", or No open issues found), with Show in overview, which opens the project's overview at the tracker's panel. A form field can link to the page where the user gets its value (`link` in the manifest, such as Jira's Create an API token).
- For Jira: the site, the Jira projects picked from the site's list, an optional Parent ID (epic) to scope to, and an optional JQL query that overrides the rest. Jira's panel shows a setup card while it is not signed in or has no Jira projects: Issue tracker, Sign in to Jira Cloud, Choose Jira projects, each done or not, and Open project settings at the first step left. Its Filters button opens the project's page at Jira projects.
- The merge method and target branch for pull or merge requests.
- Automatic branch name generation from issues (off by default), with optional per-project overrides for the agent model and prompt from Generated text (`02-worktrees.md`, `05-agents-chat.md`).
- For new issues (see New issue): optional overrides for the issue model and prompt from Generated text, and whether the repository's issue templates (`.github/ISSUE_TEMPLATE/*` or `.gitlab/issue_templates/*`) are added to the prompt, on by default.

An issue tracker on GitHub or GitLab reads the repository of the project's `origin`, as the source-control connector does. The source-control connector follows the project's `origin` remote: GitHub for a github.com host, GitLab for gitlab.com or any host `glab auth status` lists, so a self-hosted GitLab is found once `glab` is signed in to it.

## Issue trackers

Lands in: M4.

A tracker's panels are its own plugin's: Jira's and GitHub's issues differ too much for one generic view. What the app does with any tracker goes through a small interface.

| Method | Purpose |
| --- | --- |
| `resolveId(input)` | turn `123` into `PROJ-123` using the project prefix |
| `getIssue(id)` | key, title, description, state, assignee and link |
| `createFields(scope)` | what the New issue form asks for this tracker: its labels, its assignees, whether the repository is public, and for Jira the fields of the chosen Jira project and issue type (see New issue) |
| `create(draft)` | create an issue from a title, a markdown body, labels, an assignee and the tracker's own fields; returns the new issue |
| `search(query)` | at most 10 open issues matching the text, newest first |
| `changed(since)` | for the knowledge base (`16-knowledge-base.md`, Sources): up to 25 issues, open or closed, changed after a time (all from the start when none is given), least recently changed first, each with its description and comments, within the project's scope (for Jira, its keys, parent or JQL) |
| `comment(id, body)` | comments on the issue: markdown, plain text on Jira; the panels and workflows' `issue.comment` use it (W2) |
| `move(id, to)` | moves the issue to the status named, case ignored: `open` or `closed` on GitHub and GitLab; on Jira the status a transition leads to, or the transition's name, a no-op when it is there already; an unknown status fails naming those it can move to. For workflows' `issue.move` (`10-workflows.md`, W2) |
| `scope(answers)` | for the project's page: the options of each `choices` field (Jira: the site's projects) and how many open issues the project's answers select, or none while they select nothing or the tracker does not count (`issues.scope`) |
| `assigned()` | at most 50 open issues assigned to the signed-in user, newest first, within the project's scope: the `issue.assigned` sensor reads it (`10-workflows.md`, W2) |

### Issue on a worktree

A worktree started from an issue knows it: core stores the tracker, key, title and link with the worktree, never in the repository. The worktree's issue panel shows it, and the worktree opens with that panel in view; a footer chip with the key and the start of the title peeks at the panel, full screen, Send to chat (Work on it) included (`01-ui-layout-theming.md`, Peek); the worktree's row in the left menu and in the overview names the key; a generated change request names it (`05-agents-chat.md`), and `@issue` in the chat's composer attaches it to a message: key, title, description and link (`05-agents-chat.md`). On a worktree with no linked issue, the default branch included, the issue and Jira ticket panels say it was not started from an issue.

### Issue details

An issue in the tracker's overview opens its details in a modal over the overview: a click on its row or card, or Enter on it. Vertical list keys snap to each row's primary open action, and `H` and `L` move onto a row's secondary buttons (such as the worktree button) and across board columns; only the worktree button starts or opens a worktree. The modal is 720px wide and at most 80% of the window high, its body scrolling with `J`, `K`, `Ctrl D`, `Ctrl U`, `G G` and `Shift G`, with `H` and `L` reaching adjacent controls; `Escape` parks a focused text field or closes the modal when not editing, returning focus to the row (`docs/decisions/0112-generic-keyboard-navigation.md`, updating `docs/decisions/0108-issue-details-and-actions.md`). It stays open on its issue while a change made in it takes the issue off the list. It shows what the worktree's issue panel shows and has the same actions, with New worktree or Open and the branch as its primary button in place of sending to a chat, which the overview has none of. Both have, in order: the summary (state, title, key, author and age), the facts that change in place, the description and comments with a comment box, and a foot with the primary button and icon buttons (`docs/decisions/0108-issue-details-and-actions.md`).

### Flows

- From the tracker's overview panel: filter or search issues, read one's details, then start a worktree from its row or its details.
- From the palette, New worktree from issue: enter a ticket id or key; the connector resolves and reads the issue, and the naming step opens for it. One that is not found is reported and nothing is created.
- The naming step accepts a typed branch name and, when enabled for the project, offers a generated one (`02-worktrees.md`).
- There is no automatic first prompt: the app has no default agent to start. The composer's `@issue` attaches the issue, and the issue panel's button sends it to the active chat (`docs/decisions/0090-issue-tracker-flows.md`).
- yaa does not move an issue's status by itself. Moving a ticket to In progress when its worktree starts, or to In review when its request opens, is a workflow (`10-workflows.md`).

### GitHub and GitLab issues

- Overview panel: open issues by default, closed ones on a toggle, filtered by text (key, title, labels, assignee and author) and by the label or assignee clicked on a row, with counts of open and closed. It lists the 50 latest of the chosen state and filters those; the counts are the host's. A row is one line: state, key, title, labels, assignee and the worktree button.
- Worktree issue panel and details: the issue with its comments; the assignee, picked from the people the repository's issues can be given to, or nobody; the labels, each removed with its button and added from the repository's labels (GitLab's first 100 of each); buttons to comment, close or reopen and edit the title and description, which are markdown; and in the panel, one that sends the issue to the active chat.

### Jira

- Overview panel: the issues the project's keys, parent or JQL select, as a list or as a board. The board groups those results into a column per status, in Jira's status-category order (to do, in progress, done); it does not read a Jira board's own columns or swimlanes. A project with no keys, parent or JQL is asked to choose them, since Jira refuses a query with no condition. The panel reads the latest 100 tickets once and filters them itself: by text, and by an assignee chosen from the people the scope's tickets are given to, and by the type or sprint clicked on a ticket. A button in the bar opens the project's settings, where the keys, parent and JQL are. One strip of status chips shows the counts and switches each status off or on in both views; the done category starts off. The view chosen is kept. A list row is one line: type, key, title, sprint, assignee, status and the worktree button.
- Worktree ticket panel and details: the ticket with its description and comments; its status, moved through the transitions Jira allows; its assignee, searched for among the people it can be given to; its priority, from those the ticket's edit screen allows; its sprint and labels; buttons to comment and to change the title; and in the panel, one that sends the ticket to the active chat. Jira Cloud's description and comments are Atlassian Document Format, which the connector converts to markdown when it reads them, so the panel shows them read-only; editing it waits for a converter both ways (Later). Comments are written as plain text.

## New issue

Lands in: M4 (`docs/decisions/0118-new-issue.md`).

New issue creates an issue in the project's tracker, typed by the user, drafted by a model, or drafted by an agent in a chat. One form serves GitHub, GitLab and Jira; the rows that differ come from the connector's `createFields`. The chat's issue draft card is in `05-agents-chat.md`. Both end in Create or Create and start worktree, which opens the naming step for the new issue, as a worktree from an issue does (`02-worktrees.md`). The board is `docs/design/mockups/NewIssue.png`.

### Entry points

- **Palette:** New issue, from any worktree and from the overview. The project is the one you are in; the project chip changes it, keeping the title, body and quote and taking the new project's tracker and remembered fields.
- **Issue panels:** a `+` in the issues plugin's panels and Jira's: at the end of the overview panel's bar, and beside Work on it in the worktree's panel. The new issue's row is tinted for a few seconds once the panel reads it.
- **From a selection:** New issue from selection, in the context menu and the palette, in the editor, a diff and the terminal. The form opens with the selection quoted under the typed line, as a markdown block quote that the issue's body ends with, which can be removed. Code is quoted with its path and lines and a permalink to the commit when the commit is on the remote; otherwise with "not pushed" and no link. A permalink needs the selected text to be the commit's: a changed or untracked file is not pushed. The source control connector writes the link for its host. Creating never waits on a link. Terminal output is quoted as a log block.
- **Failed check:** a failed job's row in the pull request panel has New issue next to Fix with agent. Its log's end is quoted, cut as Fix with agent cuts it, with a link to the run.
- **No tracker:** New issue shows as unavailable, with a link to the project's page in Settings. There is no local backlog.

### The form

- It opens as one text field with the focus in it. A single line is a valid issue: the line becomes the title and the body stays empty. Enter starts a second line, which splits the field into a title and a markdown body with a Write and Preview toggle.
- The top row has chips: the yaa project (a picker), the tracker and repository, and visibility. A public repository shows an amber Public chip; a private one, and every Jira site, a quiet lock chip.
- Under the body, the facts rows hold the labels and the assignee, and for Jira the rows below. The labels, assignee, and Jira project, type, parent and sprint used last on the project come back the next time, marked "as last time".
- **Similar issues:** once the title has settled, the tracker's `search` on it lists open issues above the foot, each with Open (the issue on the tracker's site) and Link in body, which adds "Related: #204" (or the Jira key). They never block creating.
- **Foot:** every control is the `control` height on one top edge. On the left, Draft with AI as a split button: a sparkle icon, its name and its keys (Ctrl G), joined on its right by the model's menu. After a draft it reads Redraft with AI. On the right, Create and start worktree (Ctrl Shift Enter) and Create, the primary button (Ctrl Enter), each with its keys inside. When a long model name leaves no room, those two wrap to a second line, still on the right.
- **Opens empty.** The form opens empty each time, apart from the fields remembered as last time, unless it is opened filled in: with a quote, a failed check or an agent's draft. Esc and close drop what it held.
- **Failure** (signed out, rate limited, offline): the form stays open with the error in it, a sign-in link where signing in fixes it, and when to try again for a rate limit. Create becomes Try again, and nothing is cleared.
- **Success:** the form closes and a toast shows the key with copy link and open. The new row shows in the issue panel at once, briefly tinted, since creating counts as a change made from yaa (see Polling above).

### Drafting with AI

- Draft with AI (Ctrl G) turns the typed line, and any quote, into a title and a markdown body through a one-shot in core, with the project's issue model and prompt (`05-agents-chat.md`). Core adds below the prompt: the note, the quote (which the body keeps as it is, so the model refers to it rather than repeat it), the repository's labels, the similar issues, the repository's issue templates where the project allows them, and the format of the reply.
- The labels come only from the repository's existing ones; core drops any other the model names.
- While it drafts the form stays usable, and the Draft with AI button reads "Drafting… Stop". Esc or the button stops the draft, not the form. A field the user typed in is never overwritten; only empty ones are filled. Back to my note restores the original line.
- Without a model, Draft with AI opens the model picker once; the pick is saved as `generate.issueModel`. Typing and creating need no model (`docs/decisions/0061-generated-text.md`).
- The one-shot runs in a scratch folder without the repository (`05-agents-chat.md`), so it drafts from what the form gives it. An issue that needs the code read is drafted in a chat.

### Jira fields

- The Jira rows come from Jira's create metadata for the chosen Jira project and issue type: the Jira project (a chip in the top row), type, priority, parent, sprint (the backlog or the active sprint), and every other field Jira requires, marked `*`. Changing the type reads them again, which can add or remove rows.
- Create stays disabled until the required fields are set. A required field the form cannot show names the field and offers Copy issue, which copies the title and body as markdown, since Jira Cloud's create page takes no values in its URL (`docs/decisions/0118-new-issue.md`).
- The body is markdown and is converted to Atlassian Document Format on create: headings, paragraphs, emphasis, lists, task lists, code spans and blocks, quotes and links.
- Similar issues use JQL `text ~` on the title within the Jira project, done issues left out.
