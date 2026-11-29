<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Agent providers and chat

Lands in: M2. The fake agent, core's ACP session and the normalized events: M1. Generated text: M3. Pi, Hermes and the CLI view toggle: Later.

The chat is the app's own interface on top of an existing agent. A provider plugin connects one agent; the chat UI only ever sees a normalized event stream.

**Provider interface**

- `detect()` finds the installed agent and its version.
- `authStatus()` reports whether it is signed in.
- `spawn({cwd, off})` says how to start the agent for a session in a worktree, without the MCP servers and skills named in `off`.
- `discover({cwd, repository})`, optional: the MCP servers and skills the agent would load (`09-mcp-skills.md`).
- Sessions, which core runs, accept `send`, `cancel`, config changes (model, effort, mode), and answers to permission requests and agent questions, and emit normalized events.
- Models, effort levels and modes come from the session's ACP config options, grouped by category (`model`, `thought_level`, `mode`). Effort levels depend on the model, so the pickers follow every config update from the agent. A value an agent lists twice is offered once, and each carries the agent's description of it and a short note when the agent gives one, such as Copilot CLI's cost multiplier of a model. Before a chat exists, for example in settings, core opens a session without a prompt to read them; neither agent persists such a session (`docs/decisions/0014-acp-coverage.md`).

**Connected**

A provider is connected when its agent is installed, not known to be signed out, and opens a session. Core checks this for the settings screen: it opens a session without a prompt in a folder of the app's own, reads the models from its config options, and ends the agent, giving up after 30 s. A session refused with `auth_required` reads as signed out, with the agent's own instructions.

* `login` in the manifest is how to sign in: the agent's own command, which core runs.

The provider plugin implements detection, auth and the spawn configuration: either a command on the machine or the plugin's own agent module (`docs/decisions/0032-agent-providers.md`). Core starts the agent process from that configuration in the worktree, with `YAA_WORKTREE_INDEX` set, holds the ACP connection and implements the session methods, so a plugin host crash does not end a session (see `00-overview.md`). Each provider also declares its capabilities in its manifest (resume, usage, effort levels, discovery, MCP server toggling and skill toggling), and the UI hides what a provider does not declare, and how its agent takes the worktree's permission mode (see `11-platform-services.md`). A provider is ready for a chat when its agent is installed and not known to be signed out; a sign-in state it cannot read does not block.

**Supervision**

Core logs what an agent writes to stderr. An agent that ends while its session is open, between turns too, fails the session with how it ended and its last 20 lines, which sets the worktree to Error, and the chat's next prompt starts it again and resumes the session (`11-platform-services.md`); one that ends while the session opens fails the start with the same. Finishing a worktree, removing its project or quitting yaa ends the agent and every process it started in its process group.

**Fake agent**

A fake ACP agent ships as a dev-only provider (the `fake-agent` plugin over `packages/fake-agent`). It replays scripted turn files (message and thinking chunks, markdown with code split across chunks, a plan, tool calls with output and a diff, a permission request, a question, the session title, usage, a long reply in small fast pieces, a short one-line reply, and a turn that fails), offers a model, effort and mode to pick, of which the small model has no effort levels and the modes include one for each permission mode, takes images, lists a fixed set of MCP servers and skills and resumes any session, keeping no context, each step with its own delay. The scripts are TypeScript typed against the ACP SDK's types, and each is a slash command: a prompt whose first line names one plays it, any other prompt plays the default. Core runs it as a process over stdio, as a real agent runs; tests connect to it in-process with the delays scaled to zero. Developers use it to build the chat, state and workflow UI without a login or token cost.

**Transport**

Prefer the Agent Client Protocol (ACP), which the first target agents support: [Copilot CLI added ACP support in public preview in January 2026](https://github.blog/changelog/2026-01-28-acp-support-in-copilot-cli-is-now-in-public-preview/), and the [ACP agent list](https://agentclientprotocol.com/get-started/agents.md) shows Hermes Agent with native support and Pi through the pi-acp adapter. Pi also has its own RPC mode as a fallback. First providers: GitHub Copilot CLI and Claude Code, both over ACP. Core speaks ACP v1 through `@agentclientprotocol/sdk`, using its unstable entrypoint, because usage per turn, agent questions, auth status and resume are unstable features. What each agent exposes varies; the M0 results per agent are in `docs/decisions/0014-acp-coverage.md`.

**Supported agents and sign-in**

- **Claude Code** and **GitHub Copilot CLI** are the first providers, in that order. Claude Code runs through the open-source adapter `@agentclientprotocol/claude-agent-acp` (formerly `@zed-industries/claude-code-acp`), which wraps the Claude Agent SDK. yaa ships neither: the first start downloads the versions the plugin pins, which needs `npm` (`docs/decisions/0058-claude-adapter-download.md`). Copilot CLI runs as `copilot --acp`.
- **Pi and Hermes** follow, as described above.
- **Sign-in:** each provider reports its auth state, and its manifest names the agent's own login command (`claude auth login`, `copilot login`). The chat offers a sign-in action when the agent is signed out, or refused the last chat, which runs that command in a new terminal of the worktree and shows it; a button checks the agent again (`docs/decisions/0053-steps-and-sign-in-in-terminals.md`). The settings screen names the command. The app does not store agent credentials. The Claude provider reads the state from `claude auth status --json`. Copilot CLI has no way to report it short of opening a session, so its provider reports it as unknown; signed out, the agent refuses the session with ACP's `auth_required` error, and core fails the start with the agent's own sign-in instructions from its auth methods (`docs/decisions/0039-copilot-sign-in-state.md`).
- **Claude subscription or API:** a logged-in `claude` CLI runs on the Pro or Max subscription, and an `ANTHROPIC_API_KEY` in the environment switches billing to the API. The provider shows which one is active, with the plan. Whether a subscription may be used through a third-party client is a policy question to check before relying on it.

**Generated text**

Commit messages, PR descriptions (M4) and branch names come from a model the user picks per task in settings, from any provider. Each task has its own editable prompt, and no model until one is picked: asking for text then says where to pick it.

- **Settings:** the Generated text page has, for each task, a list of the models of every connected agent and the prompt (`generate.commitModel`, `generate.commitPrompt`, `generate.branchModel`, `generate.branchPrompt`). Core adds what the task is about below the prompt.
- **Commit message:** the prompt, the latest 20 commit subjects, what is typed in the commit box, and the changes: the staged ones, or all of them, untracked files included, when nothing is staged. Changes are cut to 60,000 characters, the long files sharing what the short ones leave.
- **Branch name:** the prompt and the description without its leading ticket id, which is put in front of the reply's first line (`02-worktrees.md`).
- **One-shot:** core runs it over ACP, so every provider can (`docs/decisions/0061-generated-text.md`): a session with one prompt on the picked model, in the strictest permission mode, with every permission request refused and every question declined. It runs in a scratch directory owned by the app, so it does not show in a worktree's sessions, is deleted afterwards where the agent supports that, and fails after 90 s. A code fence or quotes around the reply are taken off.

**Normalized events**

Capabilities (whether the agent takes images, sent when the session opens), prompt (the user's message with its attachments, which starts a turn), message chunk, thinking chunk, tool call (start, update, end, kind, file locations, output, and where the agent says them, its name for the tool and its short arguments), plan, context (the names of the MCP servers and skills a session opened with, from a provider that lists them), permission request and its answer, question and its answer, available commands (slash commands and skills), session title, config options, usage (context used and size, the model it is of and cost when the agent reports them), turn end (stop reason, tokens for the turn), error, resuming (the agent starts again for a stored chat, see `11-platform-services.md`), and interrupted (the turn was under way when yaa closed). A permission request or question waits until it is answered or the turn is cancelled, which answers it as cancelled. Questions are ACP form elicitations: core advertises `elicitation.form` and turns the requested JSON Schema into text, number, yes-or-no and single or multiple choice fields, each with the description the agent gives it and each option with its own. A text field the agent sends after a choice, where Claude Code lets the user answer in words (its name ends in `_custom`), joins that choice as an "other" row. Core stamps each event with when it arrived, which is where durations come from, and keeps and stores every event of a session, numbered, so a client that connects later, or yaa after a restart, reads the history first. These are also the events plugins subscribe to.

**Chat UI**

The chat is the `chat` plugin's panel (`docs/decisions/0034-chat-plugin.md`).

- A virtualized transcript that renders markdown, code blocks (Shiki, highlighted when on screen and complete), the agent's activity, inline diffs, and the latest plan above it. Activity is a run of thinking and tool calls between the agent's words, as one row each: thinking with what it is about and how long it took, and a tool call by what it is, as far as the agent says: a skill with its name, an MCP tool with its server, a search with its query, a command, a read or a fetch, with the time it took and a spinner while it runs. A group is open while the agent works and folds into one line once it goes on, such as "Worked for 48s, thought, 2 searches, 3 files, 1 command", which opens on request; a change to a file stays on its own row, with its size, and opens as a diff. Details open on demand, at once for a failed call. A call still open when its turn ends shows as stopped. Events that arrive between two frames render together. The transcript stays at its end while it streams, unless scrolled up.
- The transcript and the composer share one centred column at most 768px wide. What the user sent is a bubble at its right; the agent's text takes the column's width, with no background.
- Under each response, while it is pointed at or focused, one line says what it used: the model, the tokens, how long it took and what it cost; it opens to tell the tokens apart. The model is the one the agent says the usage is of, else the one picked. Only what an agent reports shows: Claude Code reports a cost in USD for the session, which is an estimate, not what a subscription bills, and the chat takes the difference for a turn; Copilot CLI reports no cost per response, so none shows (`docs/decisions/0065-response-usage.md`).
- An agent's question shows one field at a time, as a card with a stepper of numbered steps (the ones passed checked and, once passed, clickable), the question, its options as rows with a number key each, the description of an option under it, and Skip all, Back, and Next or Answer on the last step. A question takes the keyboard when it arrives, unless a message is being written. Number keys pick and focus the option, Space picks the one in focus, Enter picks it where one can be chosen and goes on, and J and K or the arrows move between options. An answered question shows what was answered in one line.
- File paths and links are clickable: a path in the worktree opens the file in the editor at the line, a web URL opens in the browser. A code span counts as a path when it has an extension and a folder or a line.
- A composer, rounded, with an attach button, a button for each option the agent reports (permissions, mode, model and effort), the counts of MCP servers and skills, a context meter whose tooltip shows the cost, and send. Each option's button opens a menu from itself, which lists the values with their description and note, marks the current one and closes on Escape or a pick, returning focus to the prompt. An agent without effort levels for the model has no effort button, and the effort menu follows the model. Typing `/` suggests commands. Attachments are files, sent as links the agent reads, and pasted images, for an agent that takes them. Each chat keeps its own draft, also across worktree switches; while a turn runs the draft waits, and send is stop.
- While a new chat starts, the provider list says which agent is starting.
- The agent, permission mode, mode, model and effort are always on screen as the composer's buttons, with the counts of loaded skills and MCP servers beside them, so hidden state is never a surprise. The panel header names the chat and the agent it is with.
- Several chats per worktree. The panel header names the chat on screen, switches between them and starts a new one, which asks for the provider. Chat events drive the worktree state badge (Running, Needs attention, Error).
- Keys, while the chat panel is focused: Enter sends and Shift Enter breaks the line; Escape stops the turn, after a first Escape that parks the prompt when typing in it; I writes a message and / a command; Alt H switches chat, J and K or the arrows, with the prompt not being typed in, move through what the transcript folds and Enter opens or closes it, Alt M, Alt E and Alt P open the model, effort and mode menus (the permissions menu opens from the leader menu, A P; the menus move with the arrows, J and K or Ctrl N and P, and Enter picks), Alt F attaches files, and Page Up and Page Down scroll. A command restarts the chat's agent on its session, refused while a turn runs. Suggestions move with the arrows or Ctrl N and P, Enter or Tab takes one and Escape dismisses them. Alt N starts a new chat from anywhere.

**Chat view: our interface or the agent's CLI**

- Each chat has a toggle between our interface, over ACP, and the agent's own terminal UI, which runs in an app terminal in the worktree.
- Switching is a handoff: the active view closes and the same agent session resumes in the other view where the agent supports resuming. Where it does not, the toggle starts a new chat and says so. Claude Code and Copilot CLI both resume an ACP session by its id in their own CLI (`--resume <id>`).
- In CLI view the app gets no normalized events, so worktree state, attention and usage are limited to what the process and the agent's own files reveal. [claude-code-cli-acp runs the real Claude Code CLI in a PTY and reads its transcript to serve ACP](https://docs.rs/crate/claude-code-cli-acp/0.1.1), which is one possible way to keep both views on one session.

**Extension through plugins**

A chat renderer registry lets a plugin render a specific tool-call kind or message part. Event subscriptions let a plugin react to an agent question by opening a dedicated questionnaire panel, or show the skills an agent loaded in its own panel.
