// A titled part of a settings section, listing its settings by key.
export type SettingsGroup = { title: string; keys: readonly string[] };

// A page of the settings screen. Plugins add one each with their settings
// contribution.
export type SettingsSection = {
	id: string;
	title: string;
	description: string;
	groups: readonly SettingsGroup[];
	// Something of the app's own that the page shows below its groups.
	view?: "agents" | "mcp-skills" | "connectors" | "background";
	// Settings the view shows in its own rows rather than in a group.
	viewKeys?: readonly string[];
};

// Core's pages, in the order the settings screen lists them; each core
// setting (`coreSettings` in @yaa/contracts/settings) is on one.
export const coreSettingsSections: readonly SettingsSection[] = [
	{
		id: "appearance",
		title: "Appearance",
		description: "Colour, text and the layout of the panels.",
		groups: [
			{
				title: "Colour",
				keys: [
					"appearance.followSystem",
					"appearance.theme",
					"appearance.lightTheme",
					"appearance.customAccent",
					"appearance.accent",
					"appearance.monoFileIcons",
				],
			},
			{
				title: "Text",
				keys: [
					"appearance.textSize",
					"appearance.uiFont",
					"appearance.codeFont",
				],
			},
			{
				title: "Layout",
				keys: [
					"appearance.panelGap",
					"appearance.panelRadius",
					"appearance.focusEdge",
					"appearance.dimInactive",
					"appearance.focusHeaderFooter",
				],
			},
			{ title: "Header", keys: ["appearance.viewNames"] },
			{
				title: "Left menu",
				keys: ["appearance.title", "appearance.projectIcons"],
			},
		],
	},
	{
		id: "worktrees",
		title: "Worktrees",
		description: "Where new worktrees go.",
		groups: [
			{
				title: "New worktrees",
				keys: ["worktree.directory"],
			},
		],
	},
	{
		id: "notifications",
		title: "Notifications",
		description:
			"What notifies while the window is not in front, and how it sounds. A project's page can turn each event on or off for the project.",
		groups: [
			{
				title: "Notifications",
				keys: ["notifications.enabled", "notifications.flash"],
			},
			{
				title: "Events",
				keys: [
					"notifications.attention",
					"notifications.attentionSound",
					"notifications.error",
					"notifications.errorSound",
					"notifications.unread",
					"notifications.unreadSound",
					"notifications.done",
					"notifications.doneSound",
					"notifications.checks",
					"notifications.checksSound",
					"notifications.plugin",
					"notifications.pluginSound",
				],
			},
			{ title: "Sound", keys: ["notifications.volume"] },
		],
	},
	{
		id: "generate",
		title: "Generated text",
		description:
			"Commit messages, branch names, pull or merge requests, issues and workflow drafts.",
		groups: [
			{
				title: "Commit message",
				keys: ["generate.commitModel", "generate.commitPrompt"],
			},
			{
				title: "Branch name",
				keys: ["generate.branchModel", "generate.branchPrompt"],
			},
			{
				title: "Pull or merge request",
				keys: ["generate.requestModel", "generate.requestPrompt"],
			},
			{
				title: "Issue",
				keys: ["generate.issueModel", "generate.issuePrompt"],
			},
			{
				title: "Workflows",
				keys: ["generate.workflowModel", "generate.workflowPrompt"],
			},
		],
	},
	{
		id: "review",
		title: "Review",
		description:
			"How an agent reviews a branch against its spec and the repository's rules.",
		groups: [{ title: "Instructions", keys: ["review.prompt"] }],
	},
	{
		id: "workflows",
		title: "Workflows",
		description:
			"How many runs triggers may start at once, and how long yaa keeps runs.",
		groups: [
			{ title: "Triggers", keys: ["workflows.maxTriggeredRuns"] },
			{ title: "History", keys: ["workflows.historyDays"] },
		],
	},
	{
		id: "keyboard",
		title: "Keyboard",
		description:
			"Keys are bound in keybindings.json, next to settings.json in the app's config folder.",
		groups: [
			{
				title: "Vim",
				keys: [
					"keyboard.vim",
					"keyboard.vimEscape",
					"keyboard.vimEscapeTimeout",
				],
			},
			{ title: "Leader menu", keys: ["keyboard.leader"] },
			{
				title: "Editor",
				keys: ["keyboard.editorAppKeys", "keyboard.editorNormalKeys"],
			},
			{ title: "Terminal", keys: ["keyboard.terminalAppKeys"] },
			{ title: "Pages", keys: ["keyboard.frameAppKeys"] },
			{ title: "Games", keys: ["keyboard.gameAppKeys"] },
		],
	},
	{
		id: "updates",
		title: "Updates",
		description:
			"New releases of yaa. A deb or rpm asks for your password to install one, and only when you choose to restart.",
		groups: [{ title: "Releases", keys: ["updates.automatic"] }],
	},
	{
		id: "background",
		title: "Background",
		description:
			"yaa's core, which runs bots, workflows and the knowledge base, can run without the window. yaa-kb and its MCP server start it when it does not run.",
		groups: [
			{
				title: "Running in the background",
				keys: ["service.keepRunning", "service.startAtLogin"],
			},
		],
		view: "background",
	},
	{
		id: "agents",
		title: "Agents",
		description: "Agents and model servers",
		groups: [{ title: "Permissions", keys: ["agents.permissionMode"] }],
		view: "agents",
	},
	{
		id: "mcp-skills",
		title: "MCP and skills",
		description: "What agents load",
		groups: [],
		view: "mcp-skills",
		// yaa's own server is its first row.
		viewKeys: ["agents.yaaTools"],
	},
	{
		id: "connectors",
		title: "Connectors",
		description:
			"Signed-in services for pull requests, merge requests, CI checks, issue trackers, chat, mail and files.",
		groups: [],
		view: "connectors",
	},
];
