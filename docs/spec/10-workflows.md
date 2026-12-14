## Workflows and automations

Lands in: Workflows track, W1 to W5 (`docs/plan.md`); each subsection names its slice. Choices and rejected options: `docs/decisions/0133-workflows.md`.

A workflow is a saved graph of steps that a person or a trigger starts and core runs durably: create a worktree, prompt an agent, run the check, review, ask the user, commit, push, open the change request, wait for CI. Its steps are yaa's own verbs, with shell and plugin steps as the escape hatch; it is not a general integration tool, since connectors and plugins are yaa's integrations. A step that needs judgement is an agent step; workflows do the sequencing, waiting and remembering. Core owns the engine and every run's state, which survives a restart; the workflows plugin owns the Workflows section, the panels and the editor.

### Definition

Lands in: W1, apart from what names a later slice.

- **A workflow is one JSON file** with an id, a name, inputs, triggers, stages, steps and the edges between them, validated by a Zod schema in `contracts`.
- **Scopes.** A project workflow lives in `.yaa/workflows/*.json`, read from the main checkout as `.yaa/worktree.json` is (`docs/decisions/0027-worktree-steps-file.md`), so it may be committed. An app workflow lives in yaa's data folder; one with a `project` input is offered in every project. An app workflow's page has a switch per project (On in projects, W5): turned off in a project, it is not offered there, a start there is refused, and its triggers there are disarmed and do not fire. The file stays as it is; core keeps the projects it is off in (`workflow_off`, migration 32). Sharing workflows with a team is out of scope (`docs/decisions/0012-no-team-sharing.md`).
- **Templates.** yaa ships Pick up an issue, Review a PR and Keep the ticket's status as built-in templates; Add workflow from template (palette) copies one into the project or the app scope. A plugin can ship templates too (W5): workflow files its manifest's `workflowTemplates` names, listed after the built-in ones with the plugin's name. A copy is the user's, so an update never changes a workflow in use.
- **Validation** on load and on save: an unknown step type, an unreachable step, a template path that does not resolve against the declared inputs and outputs, and an agent step without a permission mode are errors. An invalid workflow shows in the Workflows list with its errors and never runs.
- **Versions.** A run copies the definition it started with and keeps it, for Retry and Resume too. Editing a workflow changes new runs only; the run page says when the file has moved on.
- **Where a step sits** on the editor's canvas is its `at` (W3), kept only once the user drags it. It is not part of what a run does: moving a step neither disarms triggers nor marks runs as changed. A file the editor saves leaves out settings that repeat their defaults, so it stays as short as one written by hand.
- **Stages** name groups of steps (Plan, Build, Review, Ship, CI) for display. The engine runs steps; stages only label them.
- **Inputs** are typed: `issue`, `worktree`, `project`, `agent` (provider, model, effort and permission mode), `text`, `choice`. Each may have a default; the agent input's default comes from the file, which must name the permission mode.

### Steps

Lands in: W1 for the steps marked W1; the rest in the slice named.

Each step has an id, a type and typed settings. A step type declares its settings schema, its output schema and its ports: most have one way out, Approve has approved and rejected, If has true and false, Switch one per case and default, Wait next and timeout.

| Group | Step | Slice |
| --- | --- | --- |
| Worktree | `worktree.create` from an issue, a branch or a change request, using the project's naming strategy; it ends when the setup steps end, and a failed setup fails it. A change request opens where its branch is checked out, as from the requests panel (`06-git-review-pr.md`), and only a new worktree counts as one the run made (see Guardrails) | W1 |
| Agent | `agent.prompt`: a turn in a chat with the agent input's provider, model, effort and permission mode; the prompt is a template over the run context | W1 |
| Agent | `agent.review`: starts or continues the worktree's review (`14-review.md`) instead of a prompt of its own | W1 |
| Code | `shell` (with `output: "json"` to parse stdout as its output), `git` (stage, commit, push; never a force-push), `change.create`, `change.waitChecks` | W1 |
| People | `ask` (a form), `approve` (an Ask with Approve and Reject), `notify` | W1 |
| Flow | `if`, `repeat` (until a condition, with a required limit) | W1 |
| Flow | `workflow.run`: a child run of another workflow the project offers (its own before the app's), which the step waits for with the reason Running another workflow. Its `inputs` are templates giving an issue key, a change request's number, a worktree id, text or a choice; inputs left out take the parent's worktree, its issue and its agents of the same name, then the defaults. The child may work in the parent's worktree. It succeeds with `run` and `state`; a cancelled child fails the step; a failed child keeps the parent waiting until the child is retried or cancelled; cancelling the parent cancels the child | W2 |
| Flow | `switch`: renders `value` and goes on through the case port of that name, else `default`; outputs `value` | W4 |
| Flow | `forEach`: runs its `body` once per item of the list at `items` (a context path), which the body reads as `loops.<id>.item`, `.index` and `.round`; more items than its `limit` fails the step, none goes straight on; outputs `count` | W4 |
| Flow | `parallel`: starts each of its `branches` (2 to 8 first steps) at once as a run of its own, in the same worktree, with the run's inputs and outputs so far (Started by another run). A branch ends where its chain ends. The step's `next` is the join: it runs once every branch succeeded, with the steps the branches ran in `steps.<id>`; the step outputs `branches` (first step to run id). Branch runs stay off the board, the Run panel and the Runs list, which show the parent; its run page links them while it waits, and the Inbox lists a branch that waits on the user. A cancelled branch fails the step and cancels the others; a failed branch keeps the parent waiting; cancelling the parent cancels them. There is no separate `join` step, and a branch does not see the loops around its parallel step | W4 |
| Flow | `wait`: `minutes` (the worktree is Idle, Waiting), or an app `event` that its `when` condition over `event.*` and the run context accepts, going on through `timeout` after `timeoutMinutes` (1440 by default). An event of another project never matches. Outputs `event` | W4 |
| Issues | `issue.read` (key, title, description, state, url, labels, assignee, comments), `issue.comment`, `issue.move` (to a status by name), through the project's tracker (`04-connectors.md`) | W2 |
| Knowledge | `kb.search` (the spaces the project may read, facts first; `text` and `found`), `kb.ingest` (text into the project's space), `kb.remember` (proposes a fact to the KB inbox) | W2 |
| Bots | `bot.answer` (answers the message that started a bot's run from the bot's spaces and model; `text`, `found`), `message.reply` (posts in its thread, asking the user first while the bot reads more than its own space; `message`, `sent`) (`16-knowledge-base.md`, Bots) | K4 |
| Escape hatch | `http`: `method`, `url`, `headers` and `body` (templates), `timeoutSeconds`; outputs `status`, `ok` and `body`, parsed when it is JSON; a status that is not ok fails it unless `allowFailure` | W4 |
| Escape hatch | `plugin`: a step type a plugin contributes, `{"type": "plugin", "uses": "<plugin>.<step>", "with": {...}}`, which the plugin host runs (Plugins) | W5 |

The graph has no cycles: loops are `repeat` and `forEach` steps with a limit, so a run always ends.

### Run context, structured output and scripts

Lands in: W1.

- Every run carries `inputs`, `trigger` (the person or the event), `steps.<id>` with each finished step's outputs, and `loops.<id>` for the loops it is in (W4). Settings are templates over it: `{{ path }}` and the functions `quote`, `json`, `default` and `join`. Conditions in If, Repeat and Switch compare paths; they are not code.
- Text from outside (an issue, a pull request, a CI log, mail) is marked untrusted in the context, and `quote()` fences it in a prompt as quoted data. The permission mode is the real control (Guardrails).
- **Structured output.** An agent step may declare an `output` schema. The agent then has a `workflow_output` tool on the `yaa` MCP server and must call it with JSON that matches before its turn ends; core validates it and answers an invalid call with the errors. A turn that ends without a valid output gets one visible corrective prompt, then the step fails.
- **Scripts are shell steps** in any language, from the repository or anywhere on disk. There is no inline code step; logic many workflows share becomes a plugin step (W5).

### Starting a run

Lands in: W1.

- **Pick the workflow, then its inputs.** The Workflows panel's Run button, the Run panel, the palette's Run a workflow and `leader w r` list the project's workflows: its own and the app's, every app workflow offered in every project with its `project` input filled in. The inputs follow, one at a time in the palette: an `issue` input searches the tracker by key or by words of the title; a `change` input takes the change request's number; a `worktree` input lists the project's worktrees; a `text` or `choice` input starts at its default. An `agent` input offers the file's agent first, then the project's other ready agents with the same permission mode (W4). Enter on the last input starts the run, and the app opens the run's worktree with its Run panel as soon as it has one.
- **From an item.** Run a workflow… in the context menu of an issue row in the Issues panel, or of a worktree in the left menu, opens the same picker on the workflows with an input of that kind, the item filled in. A change request row's menu in the Pull requests panel offers it too (W4). The Issues panel keeps its New worktree button; it asks the plugin API's `workflows.start` and knows nothing more about workflows.
- **One active run per worktree.** A worktree with an active run refuses another. `worktree.create` for an issue that already has a worktree asks once: use it, or make a new one.
- Manual runs start at once and are never queued.

### Runs

Lands in: W1.

- **Run states:** Queued (a triggered run over its limits, which only Cancel acts on), Running, Waiting, Succeeded, Failed, Cancelled. Waiting has a reason: an Ask, Interrupted, Paused, Taken over, checks running, a time or an event (a wait step), a declared retry's backoff, or child runs. A run page says what started it: the user, an agent, a schedule, an event, another run, or a test run from a step (W3), with a link to that run and to the child run it waits for. Step states: Pending, Running, Waiting, Succeeded, Failed, Skipped, Cancelled.
- **Durable.** Core appends every step event to a run log in its database and derives the run from it, as worktree states are derived (`02-worktrees.md`). After a restart it replays the log, re-arms waits (timers that passed while yaa was closed end at once) and goes on. A step cut off mid-flight (an agent turn, a shell command) becomes Interrupted and waits for the user; nothing re-runs on its own unless its step type says it is safe to repeat.
- **A run sets its worktree's state**, as one of the worktree's state sources (`02-worktrees.md`):

| Run | Worktree state | Left menu label |
| --- | --- | --- |
| Running a step | Running | the stage and loop round (Build 2/3) |
| Waiting on the user (Ask, Interrupted, Paused, Taken over) | Needs attention, with the Ask's title or the reason as its reason | the stage, with the hand icon |
| Waiting on a time or an event | Idle | the stage (CI) |
| Waiting to retry | Running, Retrying | the stage |
| Failed | Error, until dismissed or acted on | the stage, in the error colour |
| Succeeded or Cancelled | none from the run | none |

  The switcher, the rail badge and OS notifications follow from these states (`11-platform-services.md`), so runs add no notification path of their own; finished checks already notify.
- **History.** Runs stay in the database with their definition, step outputs, logs (capped per step), the chats they used, and tokens and agent time from the usage table (`08-usage-cost.md`). The `workflows.historyDays` setting keeps 90 days. The Runs list filters by state, workflow, project, what started the run and age (W4).

### Chats and the user in the worktree

Lands in: W1.

- A run has one chat per agent in its worktree. Each `agent.prompt` step reuses it, so the plan's context reaches the build, unless the step says `chat: "new"`. `agent.review` uses the review's own chat (`14-review.md`).
- Run prompts go through core's prompt queue (`docs/decisions/0110-core-prompt-queue.md`). A step ends when its own turn ends. A message the user queues in that chat runs before the run's next agent step; Ctrl Enter joins the running turn, as in any chat (`05-agents-chat.md`). The chat says which run step it belongs to.
- The user may edit files and use terminals in the worktree at any time. The git step commits everything in the worktree, and the push Ask lists every changed file.

### Asks

Lands in: W1; timeouts and the other field types in W4.

- An **Ask** pauses the run and shows a form built from its fields, in the Inbox, on the run page and on the overview card. Fields have defaults from the run context, so the agent's summary arrives as an editable commit message. The answer is the step's output and its port picks the next edge. **Approve** is an Ask with Approve and Reject.
- W1 fields: text, long text (Markdown), choice, yes or no. W4 adds number, date (YYYY-MM-DD), issue (a key), worktree (a pick of the project's worktrees by branch) and file (a path in the worktree); core refuses a number, date or pick that is not one. Answers stay text.
- **Timeout** (W4): `timeout: { minutes, port }` answers an Ask nobody answered in time with its fields' defaults and goes on through the port it names; the output has `timedOut: true`. An Approve that times out to `rejected` carries the note "No answer in time" and does not cancel the run.
- An Ask names what to show beside the form in `show`: `"changes"` and `"chat"` (a line pointing at the worktree, with Open worktree on the run page), `{"step": id}` (that step's latest output), or `{"view": "<plugin>.<view>", "step": id}`, a plugin's view of that step's output (W5, Plugins); a workflow file never carries markup of its own.
- **Reject** asks for an optional note. With a note, the note goes to the run's chat as a prompt and the run returns to the step the workflow names (the check, or the plan's rewrite). Without a note the run ends Cancelled and the worktree stays, for the user to archive or delete.
- The push Ask holds the commit message and a Draft switch. The branch is the one `worktree.create` made.

### Stepping in and failures

Lands in: W1; Retry from a chosen step, Skip, and Edit and continue in W4.

- **Pause after step** lets the current step finish, then waits (Paused).
- **Take over** stops the running turn and waits (Taken over); the worktree is the user's, as if made by hand.
- **Resume** opens a step picker that starts at the step after the current one.
- **Retry step**, **Mark done** and **Cancel** act on a waiting or failed step. Retry may go on at a step picked instead (Retry from a step, W4).
- **Skip step** (W4) ends the waiting or failed step as Skipped, with no output, and goes on through its first port.
- **Edit and continue** (W4) shows the step the run stopped at (failed, or waiting but not on child runs) as JSON; saved, it replaces the step for this run only (`run.edited` in the log, so a restart keeps it) and the step runs again. It keeps its type, and its problems are refused as the editor's are. The file stays as it is.

| What happens | What the run does |
| --- | --- |
| A step fails (non-zero exit, git error) | waits with the reason: Retry step, Take over or Cancel |
| An agent errors or hits a usage limit | the step fails with the agent's reason; Retry step resumes the same chat |
| An agent ends its turn without a valid output | one visible corrective prompt, then the step fails |
| A loop reaches its limit | the repeat step fails with "Reached its limit of N rounds": Retry step runs one more round, or Take over or Cancel |
| A push is rejected | the step fails with git's reason; nothing force-pushes |
| yaa closes mid-step | Interrupted: Retry step, Mark done or Cancel |
| The workflow file changes | the run keeps its own definition |

A step may declare `retry: { attempts, backoffSeconds }` (W4; 1 to 5 attempts, 30 seconds by default): when it fails, its log says why and when it tries again, it waits Retrying for the backoff and starts again as a new attempt, and it fails as usual once out of attempts. Agent, git and change request steps never retry on their own (the file has a problem if they declare it), and every attempt shows in the timeline: nothing retries silently.

### Finishing

Lands in: W1.

- A run whose last step waits for checks ends Succeeded when they are green. Its card moves to Yours to merge until the change request merges or closes.
- Merging, archiving and deleting stay the user's, following the flow after a merge (`06-git-review-pr.md`) and the worktree rules (`02-worktrees.md`); yaa never merges. Review comments that arrive later start another workflow, not the finished run.

### The Workflows section

Lands in: W1 for Inbox, Runs and the workflow list; W2 for Triggers.

A rail section (`docs/decisions/0082-sections-and-left-rail.md`) for what crosses projects and for building workflows. Its drawer:

- **Inbox,** with its count: the runs waiting on the user (an Ask, Interrupted, Paused, Taken over) and failed runs, across projects, oldest first, each opening on the run page. The KB keeps its own inbox (`16-knowledge-base.md`).
- **Runs:** newest first, filtered by state (any, waiting on you, failed, succeeded, cancelled), workflow, project, what started it and age (today, 7 or 30 days). A run page shows the step timeline with state, duration, round and attempt, and beside it the Ask, the run's actions and the selected step's settings, output and log, then when it started, its change request and whether its file changed since; a read-only graph is its second tab. Its actions: Open worktree, Retry step (on this step or one picked), Mark done, Skip step, Take over, Resume (at the next step or one picked), Pause after step, Cancel, and Edit and continue. The meta line adds the tokens and agent time of the run's chats and its child runs' (W4). The yaa link `section/workflows/run/<id>` opens a run's page, and a Notify step's notification carries it (`11-platform-services.md`, Links). Each page of the section is a step of navigation history (`03-plugins.md`), by its path: `inbox` and `runs`, each with an optional `/<run>`, `triggers`, `bots`, `bot` with an optional `/<id>`, and `workflow/<file>`.
- **Workflows,** grouped by App and by project; an invalid or agent-drafted workflow carries a badge. A workflow's page shows its file, inputs, stages, its triggers in words with an Arm switch and a Push without asking switch per project, problems by step, its runs, Run, and Keep draft for a draft. The drawer's + (and Add a workflow from a template in the palette) copies a built-in template into a project's `.yaa/workflows` or the app's folder.
- **Triggers** (W2), with the number armed in the drawer: each workflow with triggers in each project, armed or not (or why it cannot be: a problem in its file, Bypass, a file changed since it was armed), with the next and last schedule time; the sensors with their last poll and error; and the latest events with the runs each started, which open on click, or why it started none.

### In the project

Lands in: W1.

- **Workflows panel,** a project panel in the overview grid (`docs/decisions/0086-project-overview-grid.md`), part of a new overview's default layout (above Worktrees) and added from the panel picker to an overview laid out before; moved or removed like any panel. Without workflows it offers Add a workflow. A tab per workflow with runs and All runs. On a workflow's tab the columns are its stages and each card is one run: the issue key and title, the current step, a stage progress bar, the time in the stage and the loop round. A workflow without stages, and All runs, have columns by state: Waiting on you, Running, Failed, Yours to merge. A card waiting on the user is in the attention colour and carries its action (Review plan, Review and push); a failed card is in the error colour. A click opens the run's worktree. The header has the Run button.
- **Run panel,** a worktree panel. A worktree a run created opens in its usual view with the Run panel docked in by the rule for opening a panel (`docs/decisions/0069-views.md`); views are shared by the project's worktrees, so it is placed once. It shows the stage line, the step timeline with rounds and the earlier runs of the worktree, with Pause after step, Take over and Cancel.
- **The left menu** shows a run's stage beside its worktree (Running, Waiting and Failed only).
- **Open worktree** is one step from every place a run shows: a board card's click, the run page, the Inbox and the Runs list, and `o` on the selected run.

### The editor

Lands in: W3.

- **A workflow's page is its editor,** with the tabs Graph, JSON and Runs over one working copy. The header has the name and file, Unsaved while the copy differs from the file, Undo and Redo (Ctrl Z, Ctrl Shift Z), Lay out every step again, Describe a change (Ctrl G), Save (Ctrl S), Keep draft for an agent's draft, and Run. The working copy stays while the user looks elsewhere in the section.
- **Graph** has the step outline at the left, the canvas (Svelte Flow, `@xyflow/svelte`, laid out top to bottom by `@dagrejs/dagre`) in the middle, and at the right the selected step's settings or, with none selected, the workflow's description, inputs, stages, triggers with their Arm switches, and the problems no one step has.
- **The outline** is the graph as a list in the order a run goes: after a step with more than one port, each port's steps nested under its name; a loop's body nested under it, and a parallel step's branches each under a branch row; a step two ways reach where it is first met; unreached steps last. Up and down select a step.
- **The canvas** draws a node per step, edged in its group's colour, with a handle per port; a loop's body (repeat, forEach) and a parallel step's branches leave from its right, and a loop body's last steps come back to it dashed; connecting from that right handle sets the body or adds a branch. Dragging a step keeps its place in the file (`at`); dragging from a port to a step links them; clicking selects a step or a link. It lays itself out after each change, apart from dragged steps; Lay out every step again forgets every place.
- **Settings** come from the step type's schema in `contracts`: text for templates, a name with the inputs or steps it may name, numbers, switches and choices, and JSON for the rest, such as a condition. A value that does not fit the schema is not applied and the field says why. Each step also has its id (renaming it renames every link to it), its title, its stage, and where each port leads. Core checks the working copy after each change and lists the problems by step, on the step, its node and its outline row.
- **Keys,** named in a keys bar at the foot: `a` adds a step of a type picked by name after the selected step's first free port (between it and the step it led to, in its stage); `c` connects a port of the selected step, picked when it has more than one, to a step picked by name, or to nowhere; Enter edits the selected step's settings; `d` deletes the selected link or step, and what led to the step leads on to its next step when it had one way out; `t` test-runs from the selected step. A link back to an earlier step is refused, as loops are repeat and forEach steps.
- **Save** writes the file, a draft staying a draft. A file that does not fit the schema is not written; one with problems is, and shows them. Saving a change to what an armed workflow does says that its triggers are disarmed until armed again, as for any change to the file.
- **Test run** (`t`): runs the saved workflow from the selected step with the inputs, worktree and step outputs of its latest run in the project (an app workflow asks which project), so a late step can be tried without the steps before it. It needs a saved file and a latest run that is not active; it is a run the user started, shown as a test run with a link to the run whose context it took. A test run from inside a repeat's body ends at the body's end.
- **Ctrl G** asks the workflow model (`generate.workflowModel` and its prompt, under Generated text; `docs/decisions/0061-generated-text.md`) to change the workflow as the typed sentence says. It gets the workflow guide and schema the `workflow_schema` tool gives agents, and the workflow. Its reply is shown on the canvas as a change to keep or drop: added steps edged in the done colour, changed ones in attention, and a bar naming what it adds, changes and removes. Kept, it joins the working copy like any edit, to undo or save. The workflow keeps its id.
- **JSON** shows the working copy as the file would hold it; Apply puts edited text in the working copy when it fits the schema, which is where inputs, stages and triggers are edited until they get fields of their own. **Runs** lists the workflow's runs.

### Agents writing workflows

Lands in: W1.

The `yaa` MCP server offers `workflow_schema` (the file schema, the step types with their ports, and the triggers), `workflow_validate` (errors by step), `workflow_draft` (saves a disarmed draft, shown with a badge in the Workflows list), `workflow_runs` (recent runs and their errors) and `workflow_run` (W2: starts a workflow the project offers, from the agent's worktree, with inputs given as text as `workflow.run` takes them; the agent's permission prompt for the tool is the user's say, and the run asks before it pushes). An agent never arms a trigger. A workflow file changed on disk, by an agent or a pull, is re-validated and its triggers disarmed until the user arms them again.

### Triggers

Lands in: W2.

- **Manual** (W1): as in Starting a run.
- **In the file,** `triggers` lists `{"type": "schedule", "at": "HH:MM", "days": [...], "catchUp": false}` (local time, every day without `days`), `{"type": "interval", "minutes": N}` (5 or more), and `{"type": "event", "event": ..., "when": condition}`, where `when` reads only `event.*`. A triggered run fills the project input, and the issue, change request and worktree its event names; agents, text and choices take their defaults. Validation names an input a trigger cannot fill and a text or choice without a default.
- **Schedule:** runs while yaa (from K4 the background service) runs, checked every 30 seconds. A time missed by more than 5 minutes, such as while yaa was closed, is skipped unless the trigger says `catchUp`, which runs it once.
- **Event:** core's event bus (`core/lib/events`): typed events in `contracts` (`app-events.ts`) that core's features publish: `worktree.created` (with the worktree's issue), `change.opened` and `checks.finished` (seen as core lists a project's requests, the first list after start only remembered; with the worktree's issue), `issue.assigned` (from a sensor), `kb.document.ingested` and `kb.source.synced` (with the project of a project space, none for another space, which reaches every project), and `message.received` (a bot heard a message, K4). Plugins publish the events their manifest declares (W5, Plugins), named `<plugin>.<name>`. `when` filters on the payload. The bus keeps the latest 200 events with what each did, for the Triggers page. Yap's event feed uses the same bus.
- **Sensor:** a poll that emits events where yaa cannot see them happen: `issue.assigned` reads the open issues assigned to the signed-in user (`issues.assigned`, `04-connectors.md`) every 5 minutes, backing off to an hour on errors. It polls a project only while a workflow armed there listens to its event, so arming turns it on. The first poll after start only remembers; there are no webhooks for a local app.
- **Arming.** A trigger fires only once armed for a project, an app workflow per project too. Core keeps the arming with a hash of the definition; a changed file disarms it until the user arms it again. A workflow with an agent input whose default is Bypass cannot be armed. A run a trigger would start on a worktree with an active run is skipped, and the event's log says why.
- **Limits.** Runs started by schedules and events wait as Queued past the workflow's `concurrency` (default 1) or the project's `workflows.maxTriggeredRuns` setting (default 2), counting running and waiting runs, and start the oldest first as slots free. Runs a person, an agent or another run starts do not queue.

### Guardrails for unattended runs

Lands in: W2.

- Sensors and trigger arming are opt-in per project and per workflow.
- A workflow that writes code names its permission mode; there is no hidden default.
- A run nobody started by hand (a schedule, an event, an agent's `workflow_run`, and the child runs of these) pushes and opens change requests only on a branch its own `worktree.create` made, and never force-pushes.
- Text from a ticket, pull request, review comment or CI log is untrusted: anyone who can edit a ticket can write instructions into a prompt. A run nobody started by hand never uses the Bypass permission mode: arming refuses it and its agent steps fail on it, so they run in Auto or stricter. `quote()` marks such text as data, but the permission mode is the real control.
- Such a run stops at an Ask (Push, or Stop here) before its first push or change request, unless the user armed the workflow with Push without asking for that project; an agent's run always asks.

### Plugins

Lands in: W5.

What a plugin adds to workflows, declared in its manifest (`03-plugins.md`) and listed by `workflows.catalog`; the hello plugin shows each (`hello.shout`, `hello.greeted`, `hello.card`, the Say hello template).

- **Step types** (`workflowSteps`): an id `<plugin>.<step>`, a title and description, `settings` (each `text`, `longText`, `number`, `boolean` or `choice` with `options`, with a label, a `default` or `optional`), `outputs` (fields as an agent step's structured output declares them) and an optional `view`. A workflow uses one as `{"type": "plugin", "uses": "hello.shout", "with": {...}}`: the step type stays `plugin` so the schema of every step stays one closed union, and `with` is checked against the declared settings when the file is read (a missing plugin or a setting that does not fit is a problem of the step, so the workflow does not run). A plugin step has one way out, `next`; a step after it branches on its outputs with `if` or `switch`. It may retry.
- **Running one.** The backend registers a runner with `workflows.registerStep(id, { run })`. Core renders the text settings, fills in defaults and asks the plugin host to run it with the run, the project and the worktree, and an abort signal that fires when the run is cancelled or paused; `log(text)` lines go to the step's log. The runner returns the step's output, which core checks against the declared outputs; a throw or an output that does not fit fails the step. A plugin step is not an engine step, so after a restart it is Interrupted like a shell step.
- **Events** (`workflowEvents`): `<plugin>.<name>` with a title that reads after "When" ("you say hello") and a description. The backend publishes one with `workflows.publish(name, { project, data })`; core refuses a name the manifest does not declare or a project it does not list. It goes on the bus as `{type: "plugin", plugin, name, project, data}`; a trigger or wait step names it as its `event`, and `when` reads `event.data.*`. A plugin event fills only the project input. A trigger or wait on an event neither core nor a loaded plugin publishes is a problem of the workflow.
- **Step views** (`workflowViews`): a component of the plugin's UI module (`workflowViews` in `ui.ts`) that draws a step's output, given the run, the step id, the output (null before the step ran) and the plugin's backend. It shows where an Ask's `show` names it, and on the run page as the output of a plugin step whose type names it. The workflows plugin draws it through the plugin API's `workflows.view`, so any plugin's view shows in its pages; a view that fails shows its error in its place.
- **Templates** (`workflowTemplates`): workflow files in the plugin's folder, offered as `<plugin>/<id>` in Add workflow from template; a file that is no workflow is left out with a warning in the log.
- **Agents** writing workflows read the loaded plugins' step types, events and views in `workflow_schema`, and `workflow_validate` checks against them.
- The editor lists plugin step types after core's in Add a step, with a puzzle icon and the neutral tone, and builds their settings form from the declared settings; a step whose plugin is gone keeps its id as its name and shows the problem.

### Knowledge base, bots and the background service

Lands in: W2 for the KB steps and events; Knowledge base track, K4, for the rest.

- KB events join the event bus as they are, filtered by space and source through `when`. A run reads the spaces its project may read, and a run whose agent step uses a cloud model never gets local-only spaces in its context (`16-knowledge-base.md`).
- A bot (K4) is an identity: a name, its own space and grants, a model and its channels (`16-knowledge-base.md`, Bots). Each message it hears goes on the bus as `message.received` and starts the workflow the bot names, with the event as its trigger; the untrusted-input rule is an Ask that `message.reply` puts, which the workflow cannot remove.
- Core itself is the background service (`11-platform-services.md`, Background service), so the scheduler, sensors and bots go on while the window is closed. Steps that need the window, such as a folder picker, wait until it opens.

### Examples

- **Pick up an issue** (W1 template), manual on an issue, in five stages. Plan: `worktree.create`; the agent writes a plan with structured output (plan, steps, risk); Ask to approve it, editable. Build: the agent works from the plan; `repeat` until the project check passes, at most 3 rounds, the agent fixing the failed output. Review: `agent.review`; while open Must findings remain, the review's Fix all then Review again, at most 3 rounds; Could findings stay for the user. Ship: the push Ask, commit, push, `change.create` with the plan in its description. CI: `change.waitChecks`; on red the agent fixes it from the failed job's log and pushes, at most 2 rounds, then asks the user. Green ends the run.
- **Review a PR** (W1 template), manual on a change request: `worktree.create` from its branch, `agent.review`, an Ask while the user goes through the findings; the user publishes from the review panel, since only the user publishes.
- **Keep the ticket's status** (W2 template): `worktree.created` and `change.opened` triggers, each only when the worktree has an issue, move it to the status named by its text inputs (In Progress, then In Review, as Jira names them; open or closed on GitHub and GitLab) with `issue.move` (`04-connectors.md`).
