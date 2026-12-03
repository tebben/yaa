<!-- Part of the yaa spec. -->

## Reviews with an agent

Lands in: M5 (proposed, `docs/decisions/0091-reviews-with-an-agent.md`).

A review checks a worktree's branch against what it was meant to do, with an agent doing the first read and the user deciding what stands. The agent writes findings into the review through yaa's tools; the review panel is the report; the user goes through the findings, asks about them, has the agent fix them, and publishes the ones worth keeping to the change request. Findings are annotations (`06-git-review-pr.md`), so everything an annotation does, a finding does.

**A review**

- A worktree has at most one review, stored by core: the base, the reference, the findings, the summary, and who started it with which agent and model.
- **Base:** the merge-base of the branch with its target: the change request's target, else the project's target branch, else the default branch, its remote copy when there is one. It is kept as a commit, so the review's diff does not move when the target moves; Rebase base takes the merge-base again, and findings re-anchor as they do after an edit.
- **Reference:** what the change is checked against: the change request (title, description, the issues its description closes) and the worktree's issue (`04-connectors.md`), either, both or none. The review says which it found, so a review without a spec says so instead of guessing one.
- A review stays until the worktree is finished, published or not. Starting again keeps the findings, and the agent is told which are there and how the user answered them.

**Starting a review**

- From the overview's requests panel, Review on a row checks the request out into a new worktree (`06-git-review-pr.md`), shows the project's Review view, and opens the start card. A request that has a worktree shows that worktree.
- From the pull request panel of any worktree, Review this branch, which also reviews one's own branch before a request exists.
- From the palette and the leader menu (R, V): Start review.
- **The start card** sits in the review panel: the reference it found, each with a switch (PR #212, PROJ-482); the base (`main` at `4f2a9c1`, 12 files, +340 −88); the agent and model, from those the worktree's chats can start, the active chat's by default; the instructions, Built-in or a `code-review` skill the agent lists; a field for what to look at most; and Start review. While the worktree's permission mode is Bypass and the request is from a fork, a line warns that its text reaches the agent.
- **One chat per review.** Start review opens a new chat of the picked agent and keeps it with the review; every Ask, Fix and Re-review of the review goes to that chat, whichever chat is active, so the agent keeps the whole review in its context and the worktree's other chats stay apart. Starting again continues the same chat. The panel's head links to it.
- Start review sends one message to that chat. It is the user's message, visible in the chat, built from `review.prompt` and the start card; nothing starts without the button (`docs/decisions/0090-issue-tracker-flows.md`).

**The review prompt**

`review.prompt` is a setting with the built-in text as its default, edited on the Review settings page. Core adds the facts below it: the base and its commit, the diff command (`git diff <base>...HEAD`), the commits, the reference's text marked as quoted data, the findings already there with their state and the user's replies, and what the user asked to look at. The built-in text follows the two-axis method of Matt Pocock's `code-review` skill, adapted:

- **Spec:** what the reference asks for that is missing or partial, what was built that it did not ask for, and what looks done but is wrong; each finding quotes the line of the reference. Skipped, and said, without a reference.
- **Standards:** each place the diff breaks a rule the repository writes down (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, coding-standard files and the files they point to), naming the file and rule; and the baseline smells (mysterious name, duplicated code, feature envy, data clumps, primitive obsession, repeated switches, shotgun surgery, divergent change, speculative generality, message chains, middle man, refused bequest), always as judgement calls. The repository's rules win over the baseline; what a linter or formatter enforces is skipped.
- **Correctness:** bugs a reader can show from the diff, with the input that breaks it.
- The axes are not ranked against each other. The agent may run them as parallel sub-agents where it can.
- The agent writes each finding with `review_add_finding`, sets the summary with `review_set_summary`, does not change files, and ends its turn with one line: how many findings per axis. Its chat reply stays short, since the report is the panel.

**Findings**

A finding is an annotation whose author is an agent, with:

- an **axis**: Spec, Standards or Correctness;
- a **weight**: Must (a bug, a broken rule, a missing requirement) or Could (a judgement call);
- a **title** of one line, and the body in markdown;
- an **anchor**: lines on the new or base side, a whole file, or the whole change;
- optionally a **suggested change**: the lines that replace the anchored ones.

On top of an annotation's states (`06-git-review-pr.md`), a finding can be **dismissed**, with an optional reason the agent reads next time. Separately, it can be **picked to publish**. An agent's finding the user has not looked at yet is marked new until selected.

**Tools the agent gets**

Core's `yaa` MCP server (`docs/decisions/0079-agent-tools-over-mcp.md`) has these while the worktree has a review, and only for that worktree:

| Tool | Does |
| --- | --- |
| `review_context` | the base, diff command, commits, reference, summary, and every annotation with its thread and state |
| `review_add_finding` | adds a finding: axis, weight, title, body, anchor, optional suggested change |
| `review_update_finding` | changes, resolves or withdraws one of the agent's own findings, with a note |
| `review_reply` | replies in an annotation's thread, any author's |
| `review_set_summary` | the summary: a verdict (looks good, needs changes, needs discussion) and a paragraph |
| `review_suggest_publish` | marks findings as worth publishing; the user confirms |

None of them posts to the host or changes files. An anchor the agent gives is checked against the base diff and the worktree's files; one that names no lines there is refused with why, so the agent can fix it.

**The review panel**

A new Review panel replaces the annotations list of M3 (`06-git-review-pr.md`), which was a first version: the review plugin is rebuilt around it, and nothing of the old panel's layout or keys is kept. While the worktree has no review, the panel lists its annotations with the same rows and cards, and the head offers Start review.

- **Head:** the reference (request icon, number and title; the issue key), base to head in Geist Mono with the file count and lines, the verdict as a pill, and the summary, folded to two lines.
- **Filters:** a row of toggles with counts: Open, Dismissed, Resolved; then the axes; then Mine, Agent, Reviewers. Group by axis (the default, as the method reports) or by file, in the diff's order.
- **A row:** weight icon, title, file and line in Geist Mono, the author's icon, replies, the publish mark, and a dot while new. A selected row unfolds into a card: the body, the excerpt with the anchored lines marked, the suggested change as a small diff, the thread, a reply field, and the actions.
- **Actions on one:** Open (in the diff, or the file), Fix (sends it to the active chat), Ask (sends the reply field's text to the agent about it; the answer comes back in the thread), Dismiss, Resolve, Pick to publish, Apply (writes the suggested change), Edit and Delete for one's own.
- **Foot:** one primary button, with what the review needs next: Start review, Send n to fix, or Publish n. Its menu holds the others: Re-review (the agent checks every open finding against the current code, resolves what is fixed and adds what is new), Open report, Copy report, Rebase base.
- **Selection follows the editor:** moving through annotations in the editor selects them here, and selecting here shows them there, as a click previews and Enter moves into the editor.
- Keys, while the panel is focused, with the list keys: Enter open, F fix the selected one, S send the open ones to fix, A ask (into the reply field), D dismiss a finding or delete one's own annotation after asking, X resolve or reopen, E edit, Y apply, P pick to publish, R re-review, G group by axis or file, N and Shift N the next and previous new finding.

**In the editor and the git panel**

- An annotation draws its thread under its lines (`06-git-review-pr.md`), with the author's icon, the weight for a finding, the reply field, and Fix, Ask, Dismiss and Resolve. A file or change anchor shows at the top of the file's diff or in the panel only.
- Next and previous annotation (Space R N, Space R P; `]a` and `[a` in vim normal mode) step through the open ones in the panel's order, across files, opening each diff.
- Ask (Ctrl Shift Q, Space R Q) on a selection in a diff or a file, or on a file in the git panel, writes a question: an annotation by the user that is sent at once with its lines and comes back answered in its thread. The agent may add findings while answering. While the review chat's turn runs, a question, like Fix and Re-review, waits in that chat's queue (`docs/decisions/0066-queue-and-steer.md`), marked queued on its thread, and goes when the turn ends. This replaces, for a review, the refusal `docs/decisions/0071-annotations.md` decided for sending annotations.
- The git panel's rows show how many open annotations each file has.

**The report**

- Open report shows the review as a markdown document in the editor's read view (`07-editor-files-terminal.md`): the reference, base and verdict, the summary, then the findings by axis, Must before Could, each with its place, body and state, and the questions with their answers. It is read-only, never written to the worktree, and changes as the review does. Copy report puts it on the clipboard.
- The report is a pure function of the review, with tests; publishing uses the same function for its summary.

**Publishing**

The user, never the agent, posts to the change request. Publish opens in place at the panel's foot, as merging does in the pull request panel (`docs/design/ui.md`):

- The kind of review, as the host allows: Comment, Approve or Request changes. A host refuses Approve and Request changes on one's own request, so only Comment is offered there.
- The summary, prefilled from the report's summary and the picked findings that cannot go inline, editable, with Generate.
- What will be posted: the number of inline comments and of findings in the summary, and why each that is not inline is not ("not in the request's diff", "branch not pushed").
- Inline comments go on lines of the request's diff at its head commit. While the worktree's branch differs from the head, findings on changed lines cannot be placed, and the panel offers to push first. A suggested change is posted as the host's suggestion block.
- Publishing posts one review, then marks its findings published with their link. A failure posts nothing that can be held back and says what the host answered.
- Comments that are not findings (a question's thread, a note to oneself) are never published unless picked.

**Reviewers' comments**

- While the worktree has a change request, its review comments come in through the source-control connector's cache (`04-connectors.md`) as annotations by their author, threads included, marked resolved where the host says so. They show in the panel under Reviewers and in the editor, and the agent reads them through `review_context`.
- A reply to one is posted to the host's thread at once, after the field's Send, and shows in the thread. Fix sends it to the agent as one's own are sent.

**Agent and host limits**

- A provider without the `yaa` MCP server (switched off for the worktree, `09-mcp-skills.md`) cannot write findings: Start review says so and offers to switch it on.
- The reference of someone else's request is untrusted text: it is marked as quoted data, and the review's agent is asked not to change files. The permission mode is the real control (`10-workflows.md`).
