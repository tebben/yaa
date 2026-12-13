## Workflows and automations

Lands in: Workflows track, W1 to W5 (`docs/plan.md`); each subsection names its slice. Choices and rejected options: `docs/decisions/0133-workflows.md`.

A workflow is a saved graph of steps that a person or a trigger starts and core runs durably: create a worktree, prompt an agent, run the check, review, ask the user, commit, push, open the change request, wait for CI. Its steps are yaa's own verbs, with shell and plugin steps as the escape hatch; it is not a general integration tool, since connectors and plugins are yaa's integrations. A step that needs judgement is an agent step; workflows do the sequencing, waiting and remembering. Core owns the engine and every run's state, which survives a restart; the workflows plugin owns the Workflows section, the panels and the editor.

### Definition

Lands in: W1, apart from what names a later slice.

- **A workflow is one JSON file** with an id, a name, inputs, triggers, stages, steps and the edges between them, validated by a Zod schema in `contracts`.
- **Scopes.** A project workflow lives in `.yaa/workflows/*.json`, read from the main checkout as `.yaa/worktree.json` is (`docs/decisions/0027-worktree-steps-file.md`), so it may be committed. An app workflow lives in yaa's data folder; one with a `project` input is offered in every project. Turning an app workflow off for one project comes in W5. Sharing workflows with a team is out of scope (`docs/decisions/0012-no-team-sharing.md`).
- **Templates.** yaa ships Pick up an issue and Review a PR as built-in templates; Add workflow from template (palette) copies one into the project or the app scope. In W5 a plugin can ship templates too. A copy is the user's, so an update never changes a workflow in use.
- **Validation** on load and on save: an unknown step type, an unreachable step, a template path that does not resolve against the declared inputs and outputs, and an agent step without a permission mode are errors. An invalid workflow shows in the Workflows list with its errors and never runs.
- **Versions.** A run copies the definition it started with and keeps it, for Retry and Resume too. Editing a workflow changes new runs only; the run page says when the file has moved on.
- **Stages** name groups of steps (Plan, Build, Review, Ship, CI) for display. The engine runs steps; stages only label them.
- **Inputs** are typed: `issue`, `worktree`, `project`, `agent` (provider, model, effort and permission mode), `text`, `choice`. Each may have a default; the agent input's default comes from the file, which must name the permission mode.

### Steps

Lands in: W1 for the steps marked W1; the rest in the slice named.

Each step has an id, a type and typed settings. A step type declares its settings schema, its output schema and its ports: most have one way out, Ask has approved and rejected, If has true and false.

| Group | Step | Slice |
| --- | --- | --- |
| Worktree | `worktree.create` from an issue, a branch or a change request, using the project's naming strategy; it ends when the setup steps end, and a failed setup fails it | W1 |
| Agent | `agent.prompt`: a turn in a chat with the agent input's provider, model, effort and permission mode; the prompt is a template over the run context | W1 |
| Agent | `agent.review`: starts or continues the worktree's review (`14-review.md`) instead of a prompt of its own | W1 |
| Code | `shell` (with `output: "json"` to parse stdout as its output), `git` (stage, commit, push; never a force-push), `change.create`, `change.waitChecks` | W1 |
| People | `ask` (a form), `approve` (an Ask with Approve and Reject), `notify` | W1 |
| Flow | `if`, `repeat` (until a condition, with a required limit) | W1 |
| Flow | `switch`, `forEach` (with a limit), `parallel` and `join`, `wait` (a time or an event), `workflow.run` (a sub-run that waits for the called workflow's outputs) | W2 for `workflow.run`, W4 for the rest |
| Issues | read, comment, move status, through the project's tracker | W2 |
| Knowledge | `kb.search`, `kb.ingest`, `kb.remember` (proposes to the KB inbox) | W2 |
| Escape hatch | HTTP request, plugin step | W4, W5 |

The graph has no cycles: loops are `repeat` and `forEach` steps with a limit, so a run always ends.

### Run context, structured output and scripts

Lands in: W1.

- Every run carries `inputs`, `trigger` (the person or the event) and `steps.<id>` with each finished step's outputs. Settings are templates over it: `{{ path }}` and the functions `quote`, `json`, `default` and `join`. Conditions in If, Repeat and Switch compare paths; they are not code.
- Text from outside (an issue, a pull request, a CI log, mail) is marked untrusted in the context, and `quote()` fences it in a prompt as quoted data. The permission mode is the real control (Guardrails).
- **Structured output.** An agent step may declare an `output` schema. The agent then has a `workflow_output` tool on the `yaa` MCP server and must call it with JSON that matches before its turn ends; core validates it and answers an invalid call with the errors. A turn that ends without a valid output gets one visible corrective prompt, then the step fails.
- **Scripts are shell steps** in any language, from the repository or anywhere on disk. There is no inline code step; logic many workflows share becomes a plugin step (W5).

### Starting a run

Lands in: W1.

- **Pick the workflow, then its inputs.** The Workflows panel's Run button, the Run panel, the palette's Run a workflow and `leader w r` list the project's workflows: its own and the app's, every app workflow offered in every project with its `project` input filled in. The inputs follow, one at a time in the palette: an `issue` input searches the tracker by key or by words of the title; a `change` input takes the change request's number; a `worktree` input lists the project's worktrees; a `text` or `choice` input starts at its default. An `agent` input takes the file's default in W1; picking another agent as the run starts comes in W4. Enter on the last input starts the run, and the app opens the run's worktree with its Run panel as soon as it has one.
- **From an item.** Run a workflow… in the context menu of an issue row in the Issues panel, or of a worktree in the left menu, opens the same picker on the workflows with an input of that kind, the item filled in. A change request's menu offers it in W4. The Issues panel keeps its New worktree button; it asks the plugin API's `workflows.start` and knows nothing more about workflows.
- **One active run per worktree.** A worktree with an active run refuses another. `worktree.create` for an issue that already has a worktree asks once: use it, or make a new one.
- Manual runs start at once and are never queued.

### Runs

Lands in: W1.

- **Run states:** Running, Waiting, Succeeded, Failed, Cancelled, and Queued for triggered runs (W2). Waiting has a reason: an Ask, Interrupted, Paused, Taken over, or a time or event (checks running). Step states: Pending, Running, Waiting, Succeeded, Failed, Skipped, Cancelled.
- **Durable.** Core appends every step event to a run log in its database and derives the run from it, as worktree states are derived (`02-worktrees.md`). After a restart it replays the log, re-arms waits and goes on. A step cut off mid-flight (an agent turn, a shell command) becomes Interrupted and waits for the user; nothing re-runs on its own unless its step type says it is safe to repeat.
- **A run sets its worktree's state**, as one of the worktree's state sources (`02-worktrees.md`):

| Run | Worktree state | Left menu label |
| --- | --- | --- |
| Running a step | Running | the stage and loop round (Build 2/3) |
| Waiting on the user (Ask, Interrupted, Paused, Taken over) | Needs attention, with the Ask's title or the reason as its reason | the stage, with the hand icon |
| Waiting on a time or an event | Idle | the stage (CI) |
| Failed | Error, until dismissed or acted on | the stage, in the error colour |
| Succeeded or Cancelled | none from the run | none |

  The switcher, the rail badge and OS notifications follow from these states (`11-platform-services.md`), so runs add no notification path of their own; finished checks already notify.
- **History.** Runs stay in the database with their definition, step outputs, logs (capped per step), the chats they used, and tokens and agent time from the usage table (`08-usage-cost.md`). The `workflows.historyDays` setting keeps 90 days. Filters by workflow, project, state, trigger and date come in W4.

### Chats and the user in the worktree

Lands in: W1.

- A run has one chat per agent in its worktree. Each `agent.prompt` step reuses it, so the plan's context reaches the build, unless the step says `chat: "new"`. `agent.review` uses the review's own chat (`14-review.md`).
- Run prompts go through core's prompt queue (`docs/decisions/0110-core-prompt-queue.md`). A step ends when its own turn ends. A message the user queues in that chat runs before the run's next agent step; Ctrl Enter joins the running turn, as in any chat (`05-agents-chat.md`). The chat says which run step it belongs to.
- The user may edit files and use terminals in the worktree at any time. The git step commits everything in the worktree, and the push Ask lists every changed file.

### Asks

Lands in: W1; timeouts and the other field types in W4.

- An **Ask** pauses the run and shows a form built from its fields, in the Inbox, on the run page and on the overview card. Fields have defaults from the run context, so the agent's summary arrives as an editable commit message. The answer is the step's output and its port picks the next edge. **Approve** is an Ask with Approve and Reject.
- W1 fields: text, long text (Markdown), choice, yes or no. W4 adds number, date and pickers for an issue, a worktree and a file, and a timeout that picks a port.
- An Ask names what to show beside the form: the changes, a step's output, the chat. A step type may name a view a plugin contributes instead (the review panel); a workflow file never carries markup of its own.
- **Reject** asks for an optional note. With a note, the note goes to the run's chat as a prompt and the run returns to the step the workflow names (the check, or the plan's rewrite). Without a note the run ends Cancelled and the worktree stays, for the user to archive or delete.
- The push Ask holds the commit message and a Draft switch. The branch is the one `worktree.create` made.

### Stepping in and failures

Lands in: W1; Retry from a chosen step, Skip, and Edit and continue in W4.

- **Pause after step** lets the current step finish, then waits (Paused).
- **Take over** stops the running turn and waits (Taken over); the worktree is the user's, as if made by hand.
- **Resume** opens a step picker that starts at the step after the current one.
- **Retry step**, **Mark done** and **Cancel** act on a waiting or failed step.

| What happens | What the run does |
| --- | --- |
| A step fails (non-zero exit, git error) | waits with the reason: Retry step, Take over or Cancel |
| An agent errors or hits a usage limit | the step fails with the agent's reason; Retry step resumes the same chat |
| An agent ends its turn without a valid output | one visible corrective prompt, then the step fails |
| A loop reaches its limit | the repeat step fails with "Reached its limit of N rounds": Retry step runs one more round, or Take over or Cancel |
| A push is rejected | the step fails with git's reason; nothing force-pushes |
| yaa closes mid-step | Interrupted: Retry step, Mark done or Cancel |
| The workflow file changes | the run keeps its own definition |

Retries the workflow declares (`retry: { attempts, backoff }`) come in W4. Agent, git and change request steps never retry on their own, and every attempt shows in the timeline: nothing retries silently.

### Finishing

Lands in: W1.

- A run whose last step waits for checks ends Succeeded when they are green. Its card moves to Yours to merge until the change request merges or closes.
- Merging, archiving and deleting stay the user's, following the flow after a merge (`06-git-review-pr.md`) and the worktree rules (`02-worktrees.md`); yaa never merges. Review comments that arrive later start another workflow, not the finished run.

### The Workflows section

Lands in: W1 for Inbox, Runs and the workflow list; W2 for Triggers.

A rail section (`docs/decisions/0082-sections-and-left-rail.md`) for what crosses projects and for building workflows. Its drawer:

- **Inbox,** with its count: the runs waiting on the user (an Ask, Interrupted, Paused, Taken over) and failed runs, across projects, oldest first, each opening on the run page. The KB keeps its own inbox (`16-knowledge-base.md`).
- **Runs:** newest first, filtered All, Waiting or Failed. A run page shows the step timeline with state, duration, round and attempt, and beside it the Ask, the run's actions and the selected step's settings, output and log, then when it started, its change request and whether its file changed since; a read-only graph is its second tab. Its actions: Open worktree, Retry step, Mark done, Take over, Resume (at the next step or one picked), Pause after step, Cancel. Agent time and tokens per run come with the usage filters in W4.
- **Workflows,** grouped by App and by project; an invalid or agent-drafted workflow carries a badge. A workflow's page shows its file, inputs, stages, problems by step, its runs, Run, and Keep draft for a draft. Armed triggers join it in W2. The drawer's + (and Add a workflow from a template in the palette) copies a built-in template into a project's `.yaa/workflows` or the app's folder.
- **Triggers** (W2): schedules with their next time, sensors with their last poll and error, and the recent events with what each started or why it was skipped.

### In the project

Lands in: W1.

- **Workflows panel,** a project panel in the overview grid (`docs/decisions/0086-project-overview-grid.md`), part of a new overview's default layout (above Worktrees) and added from the panel picker to an overview laid out before; moved or removed like any panel. Without workflows it offers Add a workflow. A tab per workflow with runs and All runs. On a workflow's tab the columns are its stages and each card is one run: the issue key and title, the current step, a stage progress bar, the time in the stage and the loop round. A workflow without stages, and All runs, have columns by state: Waiting on you, Running, Failed, Yours to merge. A card waiting on the user is in the attention colour and carries its action (Review plan, Review and push); a failed card is in the error colour. A click opens the run's worktree. The header has the Run button.
- **Run panel,** a worktree panel. A worktree a run created opens in its usual view with the Run panel docked in by the rule for opening a panel (`docs/decisions/0069-views.md`); views are shared by the project's worktrees, so it is placed once. It shows the stage line, the step timeline with rounds and the earlier runs of the worktree, with Pause after step, Take over and Cancel.
- **The left menu** shows a run's stage beside its worktree (Running, Waiting and Failed only).
- **Open worktree** is one step from every place a run shows: a board card's click, the run page, the Inbox and the Runs list, and `o` on the selected run.

### The editor

Lands in: W3.

A workflow opens as a page with its step outline, a canvas (Svelte Flow, `@xyflow/svelte`, laid out top to bottom by `@dagrejs/dagre`) and the selected step's settings, with tabs for Graph, JSON and Runs. The outline is the same graph as a list, so everything works from the keyboard: `a` adds a step from a picker, `c` connects to a step picked by name, Enter edits its settings, `d` deletes, `t` test-runs from the selected step with the last run's context; a keys bar names them. The canvas lays itself out after each change; a dragged position is kept in the file. Ctrl G has the generate model (`docs/decisions/0061-generated-text.md`) draft or change the graph from a sentence, shown as a change to keep or drop. Until W3, W1 shows the graph read-only, drawn by the Workflows plugin itself: the steps in layers top to bottom from the start, a repeat's body hanging off it dashed, each step in the colour of how it last ran.

### Agents writing workflows

Lands in: W1.

The `yaa` MCP server offers `workflow_schema` (the file schema and the installed step types with their settings), `workflow_validate` (errors by step), `workflow_draft` (saves a disarmed draft, shown with a badge in the Workflows list) and `workflow_runs` (recent runs and their errors). `workflow_run` (W2) starts a manual run only where the user allowed that tool. An agent never arms a trigger. A workflow file changed on disk, by an agent or a pull, is re-validated and its triggers disarmed until the user arms them again.

### Triggers

Lands in: W2.

- **Manual** (W1): as in Starting a run.
- **Schedule:** a time of day on chosen weekdays, or every N minutes or hours. It runs while yaa (from K4 the background service) runs; a missed run runs once at start only when the workflow says `catchUp`.
- **Event:** core's event bus, a new part of core: typed events in `contracts` published by core's features and by plugins, such as `worktree.created`, `change.opened`, `checks.finished`, `issue.assigned`, `kb.document.ingested` and `kb.source.synced`, with a filter on the payload (project, space, label, state). The bus keeps a short log for the Triggers page. Yap's event feed uses the same bus.
- **Sensor:** a connector that polls with backoff and emits events, such as `issue.assigned` for Jira, GitHub and GitLab. There are no webhooks for a local app. A sensor is off until a project turns it on.
- **Arming.** A trigger other than Manual fires only once armed, per project for project triggers. A run started by a trigger on a worktree with an active run is skipped and logged.
- **Limits.** Triggered runs have a limit per workflow and per project and queue past it, so a burst of assigned issues does not start twenty agents.

### Guardrails for unattended runs

Lands in: W2.

- Sensors and trigger arming are opt-in per project and per workflow.
- A workflow that writes code names its permission mode; there is no hidden default.
- Push and change request steps touch only branches the run created, and never force-push.
- Text from a ticket, pull request, review comment or CI log is untrusted: anyone who can edit a ticket can write instructions into a prompt. A run started by an event or sensor never uses the Bypass permission mode; its agent steps run in Auto or stricter. `quote()` marks such text as data, but the permission mode is the real control.
- A run started by a sensor stops at an Ask before its first push, unless the project opts out for that workflow.

### Plugins

Lands in: W5.

A plugin contributes step types (settings schema, output schema, ports and a function the plugin host runs), step views for Asks, and workflow templates, through the plugin API (`03-plugins.md`); the hello plugin shows each. A plugin step type is validated and shown in the editor like a built-in one.

### Knowledge base, bots and the background service

Lands in: W2 for the KB steps and events; Knowledge base track, K4, for the rest.

- KB events join the event bus as they are, filtered by space and source. A run reads the spaces its project may read, and a run whose agent step uses a cloud model never gets local-only spaces in its context (`16-knowledge-base.md`).
- A bot (K4) is an identity: a name, a grant, a scratch space, a provider and its channels. What it does with a message is a workflow triggered by that channel's event; the untrusted-input rule is an Ask the bot cannot remove.
- The background service (K4) also runs the scheduler and sensors, so schedules and bots go on while the window is closed. Steps that need the window wait until it opens. Whether core itself moves into the service is decided in K4.

### Examples

- **Pick up an issue** (W1 template), manual on an issue, in five stages. Plan: `worktree.create`; the agent writes a plan with structured output (plan, steps, risk); Ask to approve it, editable. Build: the agent works from the plan; `repeat` until the project check passes, at most 3 rounds, the agent fixing the failed output. Review: `agent.review`; while open Must findings remain, the review's Fix all then Review again, at most 3 rounds; Could findings stay for the user. Ship: the push Ask, commit, push, `change.create` with the plan in its description. CI: `change.waitChecks`; on red the agent fixes it from the failed job's log and pushes, at most 2 rounds, then asks the user. Green ends the run.
- **Review a PR** (W1 template), manual on a change request: `worktree.create` from its branch, `agent.review`, an Ask while the user goes through the findings; the user publishes from the review panel, since only the user publishes.
- **Keep the ticket's status** (W2): event triggers move a worktree's Jira ticket to In progress when the worktree is created from it, and to In review when its change request opens (`04-connectors.md`).
