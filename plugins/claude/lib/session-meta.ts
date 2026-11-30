import type { SwitchedOff } from "@yaa/plugin-api";

// The SDK messages the adapter is to pass on: whether Claude Code is working,
// which it also does on its own, and the background tasks it waits on
// (docs/decisions/0074-agent-activity.md).
const ACTIVITY = ["session_state_changed", "background_tasks_changed"].map(
	(subtype) => ({ type: "system", subtype }),
);

// What the adapter is asked of a session: to pass those on, and Claude Code
// settings that leave out what yaa switches off, on top of the user's own,
// which stay as they are
// (docs/decisions/0040-switching-mcp-servers-and-skills.md).
export const sessionMeta = ({ mcpServers, skills }: SwitchedOff) => ({
	claudeCode: {
		emitRawSDKMessages: ACTIVITY,
		...(mcpServers.length === 0 && skills.length === 0
			? {}
			: {
					options: {
						settings: {
							deniedMcpServers: mcpServers.map((serverName) => ({
								serverName,
							})),
							skillOverrides: Object.fromEntries(
								skills.map((name) => [name, "off"]),
							),
						},
					},
				}),
	},
});
