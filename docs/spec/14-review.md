## Reviews with an agent

Lands in: M5 (`docs/decisions/0092-reviews-with-an-agent.md`).

A review checks a worktree's branch against its intended change. The agent writes findings through yaa's tools; the user reviews them in the panel, asks questions, requests fixes and publishes selected findings to the change request. Findings are annotations (`06-git-review-pr.md`) and support the same actions.

### A review

- A worktree has at most one review, stored by core: the base, the reference, the findings, the summary, and which agent it was started with; the model is the review chat's.
- **Base:** the merge-base of the branch with its target: the change request's target, else the project's target branch, else the default branch, its remote copy when there is one. It is kept as a commit, so the review's diff does not move when the target moves; Rebase base takes the merge-base again, and findings re-anchor as they do after an edit.
- **Reference:** what the change is checked against. The app fills it from what it knows: the change request (title, description, the issues its description closes) and the worktree's issue (`04-connectors.md`). The user can add to it on the start card, or later from the panel's head:
  - an issue from the project's tracker, searched by text or typed by id and resolved as New worktree from issue does (`04-connectors.md`);
  - a file in the worktree, such as a spec or a plan, picked as Go to file picks one;
  - a few lines typed in place: what the change should do.
- **Without a reference** the agent does not ask and does not stop. It may look for one itself, as Matt Pocock's skill does: issue keys in the branch's commit messages, read through the tracker, and spec files in the repository that match the branch. Whatever it uses it names in the summary as found, not given ("Spec: docs/spec/14-review.md, found by the agent"), so the user can correct it and re-review. Finding none, it skips the Spec axis, and the head and the report say "No spec: reviewed on Standards and Correctness".
- **Whose change it is** decides what the review is for. A branch with no change request, or one whose request the signed-in account of the source-control connector opened (`04-connectors.md`), is **your own**: its findings are work for you and the agent, so the review leads to fixing them, and publishing only leaves comments. Anyone else's request is **theirs**: the findings are feedback for its author, so the review leads to publishing them. The head names which it is ("Your branch", "Ann Visser's pull request").
- A review stays until the worktree is finished, published or not. Starting again keeps the findings, and the agent is told which are there and how the user answered them.

### Starting a review

- From the overview's requests panel, a row checks the request out into a new worktree (`06-git-review-pr.md`), and its Review button (V on the row) does the same and then shows the review panel, in the project's view that has it (the Review preset's, `01-ui-layout-theming.md`), with the start card. A request that has a worktree shows that worktree, and its review when it has one.
- From any worktree, with or without a change request: Start review in the palette and the review panel, and Review this branch in the pull request panel (V). With a review there already, these show it; Start again is in the panel's menu. A review of one's own work in progress is the same review, and its findings go straight to the review chat to fix (see Whose change it is).
- From the palette and the leader menu (R, V): Start review.
- **Before the request:** while the branch has none, the pull request panel's create form offers Review first, and once there is a review it says how many Must findings are open, or the verdict, with Show, so a branch can be checked before anyone else sees it.
- **The start card** sits in the review panel: the reference it found, each with a switch (PR #212, PROJ-482), and Add spec, which offers the three kinds above, or, with nothing found, a line saying the agent will look for one; the base (`main` at `4f2a9c1`, 12 files, +340 −88); the agent, from those the worktree's chats can start, by default the active chat's, else the first that is signed in; while it is the active chat's agent, the model, from the models that chat offers, by default the one it uses (for another agent the model is set in the review chat); the instructions, Built-in or a `code-review` skill the agent lists; a field for what to look at most; and Start review. While the worktree's permission mode is Bypass and the request is from a fork, a line warns that its text reaches the agent.
- **One chat per review.** Start review opens a new chat of the picked agent and keeps it with the review; every Ask, Fix and Re-review of the review goes to that chat, whichever chat is active, so the agent keeps the whole review in its context and the worktree's other chats stay apart. Starting again continues the same chat. The panel's head links to it.
- **Queued actions:** while a turn runs or a prompt is being dispatched, core queues every review action that prompts its agent, including Ask, Fix, Re-review and verification. Chat messages and review actions share one queue per chat (`docs/decisions/0110-core-prompt-queue.md`). The panel shows each action, such as "Queued: Fix 2 findings", with Cancel until dispatch starts. A cancelled fix is not verified. A stopped or failed turn leaves the queue waiting until the user sends or steers again.
- Start review sends one message to that chat. It is the user's message, visible in the chat, built from `review.prompt` and the start card; nothing starts without the button (`docs/decisions/0090-issue-tracker-flows.md`).

### The review prompt

`review.prompt` is a setting with the built-in text as its default, edited on the Review settings page. Core adds the facts below it: the base and its commit, the diff command (`git diff <base>...HEAD`), the commits, the reference's text marked as quoted data, the findings already there with their state and the user's replies, and what the user asked to look at. The built-in text follows the two-axis method of Matt Pocock's `code-review` skill, adapted:

- **Spec:** what the reference asks for that is missing or partial, what was built that it did not ask for, and what looks done but is wrong; each finding quotes the line of the reference. Without a reference, see Reference above.
- **Standards:** each place the diff breaks a rule the repository writes down (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, coding-standard files and the files they point to), naming the file and rule; and the baseline smells (mysterious name, duplicated code, feature envy, data clumps, primitive obsession, repeated switches, shotgun surgery, divergent change, speculative generality, message chains, middle man, refused bequest), always as judgement calls. The repository's rules win over the baseline; what a linter or formatter enforces is skipped.
- **Correctness:** bugs a reader can show from the diff, with the input that breaks it; where possible, write a failing test or run the check and attach the command and output as evidence.
- The axes are not ranked against each other. The agent may run them as parallel sub-agents where it can.
- The agent writes each finding with `review_add_finding`, sets the summary with `review_set_summary`, does not change files, and ends its turn with one line: how many findings per axis. Its chat reply stays short, since the report is the panel.

### Findings

A finding is an annotation whose author is an agent, with:

- an **axis**: Spec, Standards or Correctness;
- a **weight**: Must (a bug, a broken rule, a missing requirement) or Could (a judgement call);
- a **title** of one line, and the body in markdown;
- an **anchor**: lines on the new or base side, a whole file, or the whole change;
- optionally a **suggested change**: the lines that replace the anchored ones;
- optionally **evidence**: a command, its output, and whether it passed — a failing test or check reproducing a Correctness finding, or a passing check proving a fix;
- optionally **agreed by**: other agents that raised the same finding in a second opinion.

On top of an annotation's states (`06-git-review-pr.md`), a finding can be **dismissed**, with an optional reason the agent reads next time. Separately, it can be **picked to publish**. An agent's finding the user has not looked at yet is marked new until selected.

### Tools the agent gets

Core's `yaa` MCP server (`docs/decisions/0079-agent-tools-over-mcp.md`) has these while the worktree has a review, and only for that worktree:

| Tool | Does |
| --- | --- |
| `review_context` | the base, diff command, commits, reference, summary, and every annotation with its thread and state |
| `review_add_finding` | adds a finding: axis, weight, title, body, anchor, optional suggested change |
| `review_update_finding` | changes, resolves or withdraws one of the agent's own findings, with a note |
| `review_reply` | replies in an annotation's thread, any author's |
| `review_set_summary` | the summary: a verdict (looks good, needs changes, needs discussion) and a paragraph |
| `review_suggest_publish` | marks findings as worth publishing; the user confirms |
| `review_set_reading_order` | sets a suggested reading order through the changed files, riskiest first, with one line on what each file does |
| `review_draft_reply` | drafts a reply or fix for a reviewer's thread, for the user to approve before anything is posted or changed |

None of them posts to the host or changes files. What a second opinion's chat calls them with is signed with its agent, and its summary is kept apart from the review's, whichever chat is working. An anchor the agent gives is checked against the base diff and the worktree's files; one that names no lines there is refused with why, so the agent can fix it.

### The review panel

A new Review panel replaces the annotations list of M3 (`06-git-review-pr.md`), which was a first version: the review plugin is rebuilt around it, and nothing of the old panel's layout or keys is kept. While the worktree has no review, the panel lists its annotations with the same rows and cards, and the head offers Start review.

- **Head:** the reference (request icon, number and title; the issue key), whose change it is, base to head in Geist Mono with the file count and lines, the verdict as a pill, and the summary, folded to two lines.
- Action errors can be dismissed and clear after the next successful action. A busy turn is handled by core's queue, never shown as "A turn is already running".
- **Filter and grouping:** one filter button that names what shows ("Open · everyone") and opens a menu of states (Open, Dismissed, Resolved, Published), axes and authors (you, the agent, reviewers), each with its count; and a button that groups by axis (the default, as the method reports) or by file, in the diff's order. Nothing else sits between the head and the list.
- **A row:** weight icon, title, the place (file and line, or the line alone when grouped by file) in Geist Mono, queued or sent while it waits for or is with the review chat, and the number of replies when there are any. An unread finding has a dot. Who wrote it shows in the card, not the row.
- **The card:** a selected row unfolds into it: who and where, the body, the excerpt with the anchored lines marked or the suggested change as a small diff, the whole thread, and the reply field. Typing there and pressing Enter asks the agent; on a reviewer's thread the field replies to the host instead and says so. Each annotation keeps its own unsent reply over a reload. Under it, at most three buttons: Fix (to the review chat), Apply when there is a suggested change, and Dismiss; a `⋯` menu holds Resolve, Pick to publish, Edit and Delete for one's own, and Copy.
- **Foot:** one primary button, with what the review needs next, and a menu beside it with the rest (Re-review: checks only what changed since the last reviewed commit, re-checking open findings on changed files and adding what is new; Second opinion: a second agent reviews the same branch independently, marking findings both raise as agreed; Open report; Copy report; Rebase base; Start again).
  - Before a review: Start review.
  - Your own branch: Send n to fix, the open findings the user has not dismissed. After the fix turn finishes, a verification turn re-checks just those findings and marks them resolved with passing evidence rather than on the agent's word alone. Publish comments is in the menu, and only while a request exists.
  - Someone else's request: Publish review, which opens publishing. Send n to fix is in the menu, for a reviewer who fixes things on the author's branch.
- **Reading order:** when the agent sets a reading order, the panel shows a collapsible list of changed files ordered riskiest first (`High`, `Medium`, `Low`) with one line on what each file does; clicking one opens its branch diff. The report includes the same order.
- **Selection follows the editor:** moving through annotations in the editor selects them here, and selecting here shows them there, as a click previews and Enter moves into the editor.
- Keys, while the panel is focused, with the list keys: Enter open, F fix the selected one, Shift S send the open ones to fix, A ask (into the reply field), D dismiss a finding or delete one's own annotation after asking, X resolve or reopen, E edit, Y apply, P publish, T pick or unpick while publishing (Space is the leader), R re-review, B group by axis or file, / filter, N and Shift N the next and previous new finding. While editing or publishing, Ctrl Enter saves or posts and Escape leaves.

### In the editor and the git panel

- An annotation draws a compact card under its lines (`06-git-review-pr.md`): the weight and title, the authors, the suggested change, the latest reply, and Fix, Ask and Dismiss. The whole thread is in the panel's card, which Ask and a click on the replies open; the two never show the same thread twice in full. A file or change anchor shows at the top of the file's diff or in the panel only.
- Next and previous annotation (Space R N, Space R P; in vim normal mode `]a` and `[a`) step through the open ones in the panel's order, across files, opening each diff.
- Ask (Ctrl Shift Q, Space R Q) on a selection in a diff or a file, or Q on a file in the git panel, which takes the question in the palette, writes a question: an annotation by the user that is sent at once with its lines and comes back answered in its thread. Without a review it goes with the open annotations to the active chat. The agent may add findings while answering. While the review chat's turn runs, a question, like Fix and Re-review, waits in core's queue for that chat (`docs/decisions/0110-core-prompt-queue.md`), marked queued on its thread, and goes when the turn ends. This replaces, for a review, the refusal `docs/decisions/0071-annotations.md` decided for sending annotations.
- The git panel's branch changes rows show how many open annotations each file has (`06-git-review-pr.md`).

### The report

- Open report shows the review as a markdown document in the editor's read view (`07-editor-files-terminal.md`): the reference, base and verdict, the summary, then the findings by axis, Must before Could, each with its place, body and state, and the questions with their answers. It is read-only, never written to the worktree, and changes as the review does. Copy report puts it on the clipboard.
- The report is a pure function of the review, with tests; publishing uses the same function for its summary.

### Publishing

The user, never the agent, posts to the change request, through the source-control connector (`gh api` and `glab api`), as the hosts' own review flow does: comments on lines of the diff gathered as pending, then sent together with a summary and a verdict. Publish opens in place at the panel's foot, as merging does in the pull request panel (`docs/design/ui.md`):

- The list turns into a checklist: each finding has a box, ticked for those already picked or suggested by the agent, and only open and dismissed-for-now ones show. T ticks, Escape leaves without posting. A reviewer's thread has no box.
- The verdict, as the host allows: Comment, Approve or Request changes. Hosts refuse Approve and Request changes on one's own request, so a review of your own branch offers Comment alone and names the action Publish comments. On GitLab the comments go in as draft notes and are published together with the summary, as its own review does, Request changes setting the reviewer state that blocks the merge; GitLab records it only on tiers that have it and for someone who may approve, and keeps a plain review otherwise, which the panel says after posting (GitLab's Draft Notes API; unverified against a GitLab server).
- The summary, prefilled from the report's summary and the ticked findings that cannot go inline, editable. Ticking follows it until it is edited or generated; then it stays as it is. Generate (Ctrl G) has the change requests' model (`05-agents-chat.md`) write it from the report of the ticked findings.
- What will be posted: the number of inline comments and of findings in the summary, and why each that is not inline is not ("on the whole change", "changed since the request's head").
- Inline comments go on lines of the request's diff at its head commit. While the worktree's branch differs from the head, findings on changed lines cannot be placed, and the form offers to push first. A suggested change is posted as the host's suggestion block.
- Publishing posts one review, then marks its findings published with their link. A failure posts nothing that can be held back and says what the host answered.
- Questions and notes to oneself are never published unless ticked.

### Reviewers' comments

- While the worktree has a change request, its review comments come in through the source-control connector's cache (`04-connectors.md`) as annotations by their author, threads included, marked resolved where the host says so. They are read when the review starts, when its panel opens and when the request gets new commits. They show in the panel under Reviewers and in the editor, and the agent reads them through `review_context`.
- A reply to one is posted to the host's thread at once, after the field's Send, and shows in the thread. Fix sends it to the agent as one's own are sent.
- **Drafting replies and fixes:** the user can ask the agent to draft a reply or a fix for a reviewer's thread (or all open reviewer threads). Each draft appears on its card for the user to approve and post (or send to fix), edit, or discard; the agent never posts to the host on its own.

### Agent and host limits

- An agent without the `yaa` MCP server (switched off at a layer, or by the `agents.yaaTools` setting, `09-mcp-skills.md`) cannot write findings: the start card says so and offers to switch it on for the worktree, or, when the setting is off, opens the Agents settings.
- The agent asks for the review tools as for any tool of the `yaa` server, under its own permission mode; allowing one for good stops the asking.
- While the review chat starts, the worktree counts as having a review, so an agent that lists its tools as its session opens gets the review tools.
- The reference of someone else's request is untrusted text: it is marked as quoted data, and the review's agent is asked not to change files. The permission mode is the real control (`10-workflows.md`).
