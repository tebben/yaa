import * as z from "zod";
import { fileProblem } from "./file-problem.ts";
import { layerState, settingLayer } from "./lib/settings/setting-layers.ts";
import {
	booleanSetting,
	choiceSetting,
	colorSetting,
	keySetting,
	listSetting,
	modelSetting,
	numberSetting,
	soundSetting,
	textSetting,
	themeSetting,
} from "./lib/settings/setting-spec.ts";
import { EVENT_LABELS } from "./notifications.ts";
import { PERMISSION_MODE_LABELS, permissionMode } from "./permission-modes.ts";

export {
	type LayerState,
	originAt,
	type SettingLayer,
	type SettingOrigin,
	type SettingsAt,
	settingLayer,
	valuesAt,
} from "./lib/settings/setting-layers.ts";
export {
	type ModelChoice,
	modelChoice,
	type SettingScope,
	type SettingSpec,
	scopeAllows,
	settingSchema,
	settingSpec,
	settingSpecs,
} from "./lib/settings/setting-spec.ts";

// One schema per setting, keyed `namespace.name`. The schema carries the
// default, which a missing or rejected value falls back to.
export type SettingDefinitions = Record<string, z.ZodDefault>;

// The themes yaa ships; packages/ui has each one's colours.
export const themeChoices = [
	{ value: "yaa", label: "yaa" },
	{ value: "yaa-light", label: "yaa Light" },
	{ value: "ayu-dark", label: "Ayu Dark" },
	{ value: "catppuccin-latte", label: "Catppuccin Latte" },
	{ value: "catppuccin-frappe", label: "Catppuccin Frappé" },
	{ value: "catppuccin-macchiato", label: "Catppuccin Macchiato" },
	{ value: "catppuccin-mocha", label: "Catppuccin Mocha" },
	{ value: "everforest-dark", label: "Everforest Dark" },
	{ value: "gruvbox-dark", label: "Gruvbox Dark" },
	{ value: "kanagawa-wave", label: "Kanagawa Wave" },
	{ value: "kanagawa-dragon", label: "Kanagawa Dragon" },
	{ value: "one-dark-pro", label: "One Dark Pro" },
	{ value: "rose-pine", label: "Rosé Pine" },
	{ value: "tokyo-night", label: "Tokyo Night" },
] as const;

// Where the header shows view names: nowhere, on every view, on the one on
// screen, or the current name before the numbers, which then never move.
export const viewNameChoices = [
	{ value: "numbers", label: "Numbers only" },
	{ value: "all", label: "All names" },
	{ value: "current", label: "Name on current view" },
	{ value: "before", label: "Name before numbers" },
] as const;

export type ViewNames = (typeof viewNameChoices)[number]["value"];

// The pairs of keys that can stand in for Escape, and none.
export const vimEscapeChoices = [
	{ value: "none", label: "None" },
	{ value: "jk", label: "J K" },
	{ value: "jj", label: "J J" },
	{ value: "kj", label: "K J" },
] as const;

export type VimEscape = (typeof vimEscapeChoices)[number]["value"];

// The settings core defines; plugin settings join these with the settings
// contribution point. A setting is the app's alone unless its `scope` lets a
// project, or a worktree too, set its own (docs/spec/11-platform-services.md).
// The appearance
// defaults are the yaa theme's tokens (docs/design/tokens.json).
export const coreSettings = {
	"appearance.title": textSetting({
		title: "Header title",
		description:
			"Text at the top of the open left menu. An empty value shows yaa!.",
		default: "yaa!",
	}),
	"appearance.theme": themeSetting({
		scope: "project",
		title: "Theme",
		description:
			"The colours of the whole app. While it follows the system, the theme for dark mode.",
		default: "yaa",
	}),
	"appearance.followSystem": booleanSetting({
		title: "Follow the system",
		description:
			"Switch between the dark and the light theme as the system's light or dark mode does.",
		default: false,
	}),
	"appearance.lightTheme": themeSetting({
		scope: "project",
		kind: "light",
		title: "Light theme",
		description: "The theme while the system is in light mode.",
		default: "yaa-light",
		enabledBy: "appearance.followSystem",
	}),
	"appearance.customAccent": booleanSetting({
		scope: "project",
		title: "Custom accent colour",
		description: "Use your own colour in place of the theme's accent.",
		default: false,
	}),
	"appearance.accent": colorSetting({
		scope: "project",
		title: "Accent colour",
		description: "Selections, the cursor and the focus edge follow it.",
		default: "#8f9dff",
		enabledBy: "appearance.customAccent",
	}),
	"appearance.monoFileIcons": booleanSetting({
		title: "Monochrome file icons",
		description:
			"Draw file icons in one muted colour across files, git, editor tabs and search.",
		default: false,
	}),
	"appearance.textSize": numberSetting({
		title: "Text size",
		description: "Scales the text of the whole app.",
		default: 100,
		min: 85,
		max: 120,
		step: 5,
		unit: "%",
	}),
	"appearance.uiFont": textSetting({
		title: "Interface font",
		description: "A font family installed on this computer.",
		default: "",
		placeholder: "Geist",
	}),
	"appearance.codeFont": textSetting({
		title: "Code font",
		description:
			"Branch names, paths and code; the editor and terminal follow it unless they set their own.",
		default: "",
		placeholder: "Geist Mono",
	}),
	"appearance.panelGap": numberSetting({
		title: "Panel spacing",
		description: "The gap between panels. 0 puts them edge to edge.",
		default: 4,
		min: 0,
		max: 24,
		step: 2,
		unit: "px",
	}),
	"appearance.panelRadius": numberSetting({
		title: "Panel rounding",
		description: "The radius of the panels' corners. 0 makes them square.",
		default: 10,
		min: 0,
		max: 16,
		step: 2,
		unit: "px",
	}),
	"appearance.focusEdge": choiceSetting({
		title: "Focus edge",
		description: "How the focused panel is marked after a key moves focus.",
		default: "border",
		options: [
			{ value: "border", label: "Border" },
			{ value: "top", label: "Top line" },
		],
	}),
	"appearance.dimInactive": numberSetting({
		title: "Dim other panels",
		description:
			"How much the panels without focus fade, so the focused one stands out. 0 keeps them as they are.",
		default: 0,
		min: 0,
		max: 60,
		step: 5,
		unit: "%",
	}),
	"appearance.focusHeaderFooter": booleanSetting({
		title: "Focus header and footer with keyboard",
		description:
			"Include the header and footer when moving focus with Ctrl+J and Ctrl+K.",
		default: false,
	}),
	"appearance.viewNames": choiceSetting({
		title: "View names",
		description:
			"Which views show their name in the header, beside their number.",
		default: "numbers",
		options: viewNameChoices,
	}),
	"appearance.projectIcons": booleanSetting({
		title: "Project icons",
		description: "Show a folder icon before each project in the left menu.",
		default: false,
	}),
	// Where new worktrees go, as <directory>/<project>/<worktree>; a leading
	// ~ is the home folder (docs/decisions/0010-worktree-location.md).
	"worktree.directory": textSetting({
		scope: "project",
		title: "Worktree folder",
		description:
			"New worktrees go in <folder>/<project>/<worktree>. A leading ~ is your home folder.",
		default: "~/.local/share/yaa/worktrees",
		required: true,
		mono: true,
	}),
	// The permission mode of every worktree that was not given its own
	// (docs/spec/11-platform-services.md).
	"agents.permissionMode": choiceSetting({
		scope: "worktree",
		title: "Default permission",
		description:
			"How far a chat's agent goes without asking. Manual asks for everything, Auto for risky actions and Bypass for nothing. It applies when an agent starts, unless its worktree has a mode of its own.",
		default: "ask",
		options: permissionMode.options.map((value) => ({
			value,
			label: PERMISSION_MODE_LABELS[value],
		})),
	}),
	// Whether core adds its own MCP server to chat sessions at all; the MCP
	// and skills panel switches it per layer while this is on
	// (docs/spec/09-mcp-skills.md).
	"agents.yaaTools": booleanSetting({
		scope: "worktree",
		title: "Give agents yaa's tools",
		description:
			"Adds the yaa MCP server (worktree, review and plugin tools) to each chat's agent. The MCP and skills panel can switch it off for one project or worktree. Off adds it nowhere. It applies when an agent starts.",
		default: true,
	}),
	// Generated text (docs/spec/05-agents-chat.md): the model and the
	// instructions of each task. Core adds what the task is about below them.
	"generate.commitModel": modelSetting({
		scope: "project",
		title: "Model",
		description: "Writes the commit message from the changes.",
	}),
	"generate.commitPrompt": textSetting({
		scope: "project",
		title: "Prompt",
		description:
			"The changes, the latest commit subjects and what you typed follow it.",
		default:
			"Write a git commit message for the changes below. Match the style of the recent commit subjects. Keep the first line under 72 characters, and add a short body only when the change needs explaining. Reply with the commit message only, without signature or co-author lines.",
		required: true,
		multiline: true,
	}),
	"generate.branchModel": modelSetting({
		scope: "project",
		title: "Model",
		description:
			"Default model for generating a branch name from an issue, when enabled for a project.",
	}),
	"generate.branchPrompt": textSetting({
		scope: "project",
		title: "Prompt",
		description:
			"Default instructions for generating a branch name from an issue. The issue's key, title and description follow it.",
		default:
			"Generate a Git branch name from the issue ticket below.\n\nConventions:\n- Use lowercase kebab-case.\n- Start with the issue type: feat/, fix/, refactor/, docs/, test/, chore/.\n- Include the issue ID when available (e.g. INNO-123).\n- Add a short, descriptive summary (2–5 words).\n- Keep it concise and avoid unnecessary words.\n- Output only the branch name.",
		required: true,
		multiline: true,
	}),
	"generate.requestModel": modelSetting({
		scope: "project",
		title: "Model",
		description: "Writes the title and description of a pull or merge request.",
	}),
	"generate.requestPrompt": textSetting({
		scope: "project",
		title: "Prompt",
		description: "The commit subjects and the changes follow it.",
		default:
			"Write the title and description of a pull request for the changes below. Reply with the title on the first line, then the description in markdown: what changed and why, in short paragraphs or a short list. Keep the title under 72 characters.",
		required: true,
		multiline: true,
	}),
	"generate.issueModel": modelSetting({
		scope: "project",
		title: "Model",
		description:
			"Drafts an issue from what you typed in New issue. A project can choose its own.",
	}),
	"generate.issuePrompt": textSetting({
		scope: "project",
		title: "Prompt",
		description:
			"What you typed, the quote, the repository's labels, similar issues and its issue templates follow it, then the format of the reply.",
		default:
			'Write an issue for the note below. Give it an imperative title under 70 characters. In the body, write a short Problem section and a Proposal section, then a "Done when" checklist. Link the similar issues below that are related. Keep it under 200 words, and keep what the note says: do not invent facts. Pick labels only from the list below.',
		required: true,
		multiline: true,
	}),
	// What drafts a change to a workflow in its editor
	// (docs/spec/10-workflows.md, The editor).
	"generate.workflowModel": modelSetting({
		title: "Model",
		description:
			"Drafts a change to a workflow from what you type after Ctrl G in its editor.",
	}),
	"generate.workflowPrompt": textSetting({
		title: "Prompt",
		description:
			"How a workflow is written, the workflow as it is and what you typed follow it.",
		default:
			"Change the yaa workflow below as the request asks. Keep the ids of steps you do not change, and keep their positions. Reply with the whole workflow as one JSON object and nothing else.",
		required: true,
		multiline: true,
	}),
	// What reads scans and summarises documents in the knowledge base's
	// spaces that pick the agent (docs/spec/16-knowledge-base.md).
	"generate.knowledgeModel": modelSetting({
		title: "Model",
		description:
			"Reads scans and summarises documents in the knowledge spaces that pick your agent. Only spaces that allow agents can.",
	}),
	// How an agent reviews a branch (docs/spec/14-review.md). Core adds the
	// review's facts below it.
	"review.prompt": textSetting({
		scope: "project",
		title: "Review instructions",
		description:
			"What Start review asks the agent to do. The base, the diff command, the commits, the reference and the findings so far follow it.",
		default:
			"Review this branch thoroughly as a careful senior reviewer, on three axes that you report side by side and never rank against each other. Be comprehensive and do not hold back or cap the number of findings: report everything worth raising (bugs, missing requirements, rule violations, design/architecture concerns, missing tests, maintainability and readability suggestions) so the user can decide what to fix or dismiss.\n\nSpec: compare the change with what it was meant to do. Report what the reference asks for that is missing or only partly done, what was built that it did not ask for, and what looks done but is wrong. Quote the line of the reference each finding rests on. Without a reference, look for one yourself: issue keys in the commit messages, read through the tracker, and spec or plan files in the repository that match the branch. Name what you used in the summary as found. Finding none, skip this axis.\n\nStandards: report each place the diff breaks a rule the repository writes down, in AGENTS.md, CLAUDE.md, CONTRIBUTING.md, coding-standard files and the files they point to, naming the file and the rule. Then report baseline smells, architectural/structural concerns, missing tests, and judgement calls (mysterious name, duplicated code, feature envy, data clumps, primitive obsession, repeated switches, shotgun surgery, divergent change, speculative generality, message chains, middle man, refused bequest). The repository's rules win over the baseline. Skip what a linter or formatter enforces.\n\nCorrectness: report bugs, edge cases, race conditions, security or data-loss risks a reader can show from the diff, with the input or scenario that breaks it. Where possible, run a check or failing test and attach the command and output in evidence.\n\nGive each finding a weight: must for a bug, a broken rule or a missing requirement; could for a judgement call, suggestion, or non-blocking improvement. Anchor line-specific findings to the lines they are about (on the new side unless lines were removed); for file-wide issues omit startLine, and for cross-file, architectural, or missing-test issues that do not pinpoint one snippet, omit path to report them on the whole change. Where the fix is small, give the replacement lines as a suggested change. Run the axes as parallel sub-agents if you can.\n\nWrite every finding with review_add_finding, the summary with review_set_summary, and a suggested reading order for a human reviewer (riskiest files first, one line on what each file does) with review_set_reading_order; read the review first with review_context. Do not change files. End this turn with one line in the chat: how many findings per axis.",
		required: true,
		multiline: true,
	}),
	// How long ended workflow runs are kept (docs/spec/10-workflows.md, Runs).
	"workflows.historyDays": numberSetting({
		title: "Keep ended runs",
		description: "Runs that ended longer ago are removed as yaa starts.",
		default: 90,
		min: 1,
		max: 3650,
		step: 1,
		unit: "days",
	}),
	// How many runs schedules and events may have going at once in a
	// project; more wait as Queued (docs/spec/10-workflows.md, Triggers).
	"workflows.maxTriggeredRuns": numberSetting({
		title: "Triggered runs at once",
		description:
			"Runs that schedules and events start in one project beyond this many wait as Queued.",
		default: 2,
		min: 1,
		max: 20,
		step: 1,
		unit: "runs",
	}),
	// The key `leader` stands for in keybindings
	// (docs/spec/01-ui-layout-theming.md, Leader menu).
	"keyboard.leader": keySetting({
		title: "Leader key",
		description:
			"Opens the leader menu where keys are not text, written as in keybindings.json, such as space or ctrl+space.",
		default: "space",
	}),
	// Vim keys for the whole app: modal editing in the code editor, and text
	// fields that are parked after Enter submits them
	// (docs/spec/01-ui-layout-theming.md, docs/spec/07-editor-files-terminal.md).
	"keyboard.vim": booleanSetting({
		title: "Vim keys",
		description:
			"Modal editing in the editor, with a status line under the text where :w saves. A text field stops taking text once Enter submits it, so keys act around it at once.",
		default: true,
	}),
	"keyboard.vimEscape": choiceSetting({
		title: "Escape chord",
		description:
			"Two keys typed in a row that leave insert mode in the editor and stop editing a text field, like Escape.",
		default: "none",
		options: vimEscapeChoices,
		enabledBy: "keyboard.vim",
	}),
	"keyboard.vimEscapeTimeout": numberSetting({
		title: "Chord timeout",
		description: "How long the second key of the chord may take.",
		default: 200,
		min: 50,
		max: 1000,
		step: 50,
		unit: "ms",
		enabledBy: "keyboard.vim",
	}),
	// The keys a terminal gives up to the app while it has focus; every other
	// key goes to its program (docs/spec/01-ui-layout-theming.md).
	"keyboard.terminalAppKeys": listSetting({
		title: "Keys the terminal gives up",
		description:
			"While a terminal has focus, these keys go to the app; every other key goes to the program in it.",
		placeholder: "ctrl+shift+p",
		mono: true,
		default: [
			"ctrl+shift+p",
			"alt+space",
			"ctrl+.",
			"ctrl+h",
			"ctrl+j",
			"ctrl+k",
			"ctrl+l",
			"ctrl+shift+h",
			"ctrl+shift+j",
			"ctrl+shift+k",
			"ctrl+shift+l",
			"ctrl+shift+f",
			"ctrl+shift+n",
			"ctrl+shift+s",
			"alt+j",
			"alt+k",
			"alt+a",
			"alt+w",
			"alt+o",
			"alt+0",
			"alt+1",
			"alt+2",
			"alt+3",
			"alt+4",
			"alt+5",
			"alt+6",
			"alt+7",
			"alt+8",
			"alt+9",
			"alt+shift+h",
			"alt+shift+j",
			"alt+shift+k",
			"alt+shift+l",
			"ctrl+`",
			"ctrl+/",
			"ctrl+shift+~",
			"ctrl+shift+w",
			"ctrl+shift+c",
			"ctrl+pageup",
			"ctrl+pagedown",
			"ctrl+o",
			"ctrl+i",
			"browserback",
			"browserforward",
		],
	}),
	// The keys the code editor gives up to the app while it has focus; every
	// other key goes to the editor and its vim keys.
	"keyboard.editorAppKeys": listSetting({
		title: "Keys the editor gives up",
		description:
			"While the editor has focus, these keys go to the app; every other key goes to the editor.",
		placeholder: "ctrl+shift+p",
		mono: true,
		default: [
			"ctrl+shift+p",
			"alt+space",
			"ctrl+,",
			"ctrl+.",
			"ctrl+h",
			"ctrl+j",
			"ctrl+k",
			"ctrl+l",
			"ctrl+shift+f",
			"ctrl+shift+n",
			"ctrl+shift+s",
			"alt+j",
			"alt+k",
			"alt+a",
			"alt+w",
			"alt+o",
			"alt+0",
			"alt+1",
			"alt+2",
			"alt+3",
			"alt+4",
			"alt+5",
			"alt+6",
			"alt+7",
			"alt+8",
			"alt+9",
			"alt+shift+h",
			"alt+shift+j",
			"alt+shift+k",
			"alt+shift+l",
			"ctrl+`",
			"ctrl+/",
			"ctrl+shift+~",
			"ctrl+b",
			"ctrl+p",
			"ctrl+s",
			"ctrl+w",
			"ctrl+tab",
			"ctrl+shift+tab",
			"ctrl+pageup",
			"ctrl+pagedown",
			"ctrl+shift+t",
			"ctrl+shift+v",
			"ctrl+alt+o",
			"ctrl+shift+a",
			"ctrl+shift+q",
			"ctrl+enter",
			"ctrl+o",
			"ctrl+i",
			"browserback",
			"browserforward",
		],
	}),
	// What the code editor gives up besides, only while keys there are not
	// text, as the leader is.
	"keyboard.editorNormalKeys": listSetting({
		title: "Keys the editor gives up outside text",
		description:
			"These go to the app only while keys in the editor are not text: in vim's normal and visual mode and in a read-only file.",
		placeholder: "shift+h",
		mono: true,
		default: ["shift+h", "shift+l", "s"],
	}),
	// The keys a page in a frame, such as an artifact's, gives up to the app
	// while it has focus, the leader among them; every other key goes to the
	// page (docs/spec/01-ui-layout-theming.md).
	"keyboard.frameAppKeys": listSetting({
		title: "Keys a page gives up",
		description:
			"While a page in the app, such as an artifact, has focus, the leader and these keys go to the app; every other key goes to the page.",
		placeholder: "ctrl+shift+p",
		mono: true,
		default: [
			"j",
			"k",
			"g",
			"shift+g",
			"ctrl+d",
			"ctrl+u",
			"s",
			"shift+h",
			"shift+l",
			"ctrl+shift+p",
			"alt+space",
			"ctrl+,",
			"ctrl+.",
			"ctrl+b",
			"ctrl+h",
			"ctrl+j",
			"ctrl+k",
			"ctrl+l",
			"ctrl+shift+h",
			"ctrl+shift+j",
			"ctrl+shift+k",
			"ctrl+shift+l",
			"ctrl+shift+f",
			"ctrl+shift+n",
			"ctrl+shift+s",
			"alt+j",
			"alt+k",
			"alt+a",
			"alt+w",
			"alt+o",
			"alt+0",
			"alt+1",
			"alt+2",
			"alt+3",
			"alt+4",
			"alt+5",
			"alt+6",
			"alt+7",
			"alt+8",
			"alt+9",
			"alt+shift+h",
			"alt+shift+j",
			"alt+shift+k",
			"alt+shift+l",
			"ctrl+`",
			"ctrl+/",
			"ctrl+shift+~",
			"ctrl+p",
			"ctrl+w",
			"ctrl+tab",
			"ctrl+shift+tab",
			"ctrl+pageup",
			"ctrl+pagedown",
			"ctrl+shift+t",
			"ctrl+o",
			"ctrl+i",
			"browserback",
			"browserforward",
		],
	}),
	// The keys a game in a scene, such as Yap under the user's control, gives
	// up to the app while it has focus; every other key, Space and Escape
	// included, goes to the game (docs/decisions/0123-yap-and-scenes.md).
	"keyboard.gameAppKeys": listSetting({
		title: "Keys a game gives up",
		description:
			"While you play a game in the app, such as Yap, these keys go to the app; every other key goes to the game.",
		placeholder: "ctrl+shift+p",
		mono: true,
		default: ["ctrl+shift+p", "alt+space"],
	}),
	"updates.automatic": booleanSetting({
		title: "Check for updates automatically",
		description:
			"Looks for a new release after the start and every four hours, and downloads it. Installing waits until you restart or quit.",
		default: true,
	}),
	// Whether the core runs on without the window, and starts at login
	// (docs/decisions/0018-core-transport-messageport.md).
	"service.keepRunning": booleanSetting({
		title: "Keep running when yaa closes",
		description:
			"The core goes on without the window: bots answer, schedules and triggers run, and the knowledge base syncs. Opening yaa shows what happened. Quit yaa from the palette to stop it.",
		default: false,
	}),
	"service.startAtLogin": booleanSetting({
		title: "Start at login",
		description:
			"Starts the core without a window when you log in, so bots and schedules run before you open yaa. It keeps running until you quit yaa.",
		default: false,
	}),
	// Whether anything notifies, which events do while the window is not in
	// front, and their sounds (docs/spec/11-platform-services.md). A project
	// can turn an event on or off for itself.
	"notifications.enabled": booleanSetting({
		title: "Notifications",
		description:
			"Show notifications and play their sounds, flash the window, and count what waits on you on the app's badge.",
		default: true,
	}),
	"notifications.flash": booleanSetting({
		title: "Flash the window",
		description:
			"Ask for attention when a notification shows, until you come back to yaa.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.attention": booleanSetting({
		scope: "project",
		title: EVENT_LABELS.attention,
		description: "An agent asks a question or for permission.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.attentionSound": soundSetting({
		scope: "project",
		title: "Sound",
		default: "chime",
		enabledBy: "notifications.attention",
	}),
	"notifications.error": booleanSetting({
		scope: "project",
		title: EVENT_LABELS.error,
		description: "A turn or a setup step fails.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.errorSound": soundSetting({
		scope: "project",
		title: "Sound",
		default: "blip",
		enabledBy: "notifications.error",
	}),
	"notifications.unread": booleanSetting({
		scope: "project",
		title: EVENT_LABELS.unread,
		description: "An agent ends its turn.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.unreadSound": soundSetting({
		scope: "project",
		title: "Sound",
		default: "pop",
		enabledBy: "notifications.unread",
	}),
	"notifications.done": booleanSetting({
		scope: "project",
		title: EVENT_LABELS.done,
		description: "A worktree's request is merged.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.doneSound": soundSetting({
		scope: "project",
		title: "Sound",
		default: "chime",
		enabledBy: "notifications.done",
	}),
	"notifications.checks": booleanSetting({
		scope: "project",
		title: EVENT_LABELS.checks,
		description: "The checks of a worktree's request pass or fail.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.checksSound": soundSetting({
		scope: "project",
		title: "Sound",
		default: "pop",
		enabledBy: "notifications.checks",
	}),
	"notifications.plugin": booleanSetting({
		title: EVENT_LABELS.plugin,
		description: "A plugin posts one, such as a bot with an answer.",
		default: true,
		enabledBy: "notifications.enabled",
	}),
	"notifications.pluginSound": soundSetting({
		title: "Sound",
		default: "pop",
		enabledBy: "notifications.plugin",
	}),
	"notifications.volume": numberSetting({
		title: "Volume",
		description: "How loud the sounds play.",
		default: 60,
		min: 0,
		max: 100,
		step: 10,
		unit: "%",
		enabledBy: "notifications.enabled",
	}),
} satisfies SettingDefinitions;

export type CoreSettings = z.infer<z.ZodObject<typeof coreSettings>>;

// The settings as core resolved them, sent to clients: settings.json, and
// each project's and worktree's file by id.
export const settingsState = z.object({
	// The folder of settings.json, beside the projects' and worktrees'
	// folders of files.
	dir: z.string(),
	// settings.json's values, defaults filled in.
	values: z.record(z.string(), z.unknown()),
	problems: z.array(fileProblem),
	// The keys settings.json sets.
	set: z.array(z.string()),
	projects: z.record(z.string(), layerState),
	worktrees: z.record(z.string(), layerState),
});

export type SettingsState = z.infer<typeof settingsState>;

// A change from the settings page, to settings.json or to a project's or
// worktree's file. Without a value the setting leaves the file, so the
// layer below applies; in settings.json, so does its default.
export const settingChange = z.object({
	key: z.string(),
	value: z.unknown().optional(),
	layer: settingLayer.optional(),
});

export type SettingChange = z.infer<typeof settingChange>;
