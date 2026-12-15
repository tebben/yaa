import type { SettingsScope } from "./settings-layers.ts";

const layered = [
	{ command: "settings.scope.app", label: "app" },
	{ command: "settings.scope.project", label: "project, again to pick" },
	{ command: "settings.onlySetHere", label: "set here only" },
	{ command: "settings.reset", label: "reset to the layer below" },
];

const agentKeys = [
	{ command: "agents.update", label: "update" },
	{ command: "agents.signIn", label: "sign in" },
	{ command: "agents.check", label: "check again" },
];

// The keys the settings screen's strip names: the scopes' only as far as
// the page's settings reach, and the Agents page's rows' on that page.
export const screenKeys = (
	reach: SettingsScope,
	agents: boolean,
	shortcut: (command: string) => readonly string[] | undefined,
) =>
	[
		...(reach === "app" ? [] : layered),
		...(agents ? agentKeys : []),
		...(reach === "worktree"
			? [
					{
						command: "settings.scope.worktree",
						label: "worktree, again to pick",
					},
				]
			: []),
		{ command: "settings.focusMenu", label: "pages" },
	].flatMap(({ command, label }) => {
		const found = shortcut(command);
		return found === undefined ? [] : [{ keys: found, label }];
	});
