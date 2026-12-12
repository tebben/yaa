import type { DiscoveredItem, Discovery } from "@yaa/plugin-api";
import * as z from "zod";

// What `pi mcp list --json` prints, as far as the provider reads it (Pi
// 1.7.0): the servers of `~/.pi/agent/mcp.json` and, in a trusted folder, of
// its `.pi/mcp.json`. Servers an extension registers are not in it.
const mcpList = z.object({
	servers: z.array(
		z.object({
			name: z.string().min(1),
			scope: z.string(),
			source: z.string(),
			enabled: z.boolean(),
		}),
	),
});

// The skills among the commands pi's RPC mode lists (`get_commands`, Pi
// 1.7.0), named `skill:<name>`. Pi lists only the skills it loads: a folder's
// own skills only once the user trusts the folder.
const command = z.object({
	name: z.string(),
	description: z.string().optional(),
	source: z.string(),
	sourceInfo: z.object({ path: z.string().min(1), scope: z.string() }),
});

const commandsResponse = z.object({
	type: z.literal("response"),
	command: z.literal("get_commands"),
	success: z.literal(true),
	data: z.object({ commands: z.array(z.unknown()) }),
});

// The request pi's RPC mode answers with its commands; pi ends when its input
// does.
export const COMMANDS_REQUEST = `${JSON.stringify({ type: "get_commands" })}\n`;

const SKILL = "skill:";

// A skill as discovery shows it, and the file pi loads it from.
export type PiSkill = { item: DiscoveredItem; path: string };

const level = (scope: string): DiscoveredItem["level"] =>
	scope === "project" ? "worktree" : "user";

// The skills pi loads, from what its RPC mode printed for `COMMANDS_REQUEST`.
export const parseSkills = (stdout: string): PiSkill[] => {
	const response = stdout
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line) => commandsResponse.safeParse(JSON.parse(line)))
		.find(({ success }) => success);
	if (response?.data === undefined) {
		throw new Error(`pi did not list its commands: ${stdout}`);
	}
	return response.data.data.commands
		.filter(
			(entry) =>
				typeof entry === "object" &&
				entry !== null &&
				"source" in entry &&
				entry.source === "skill",
		)
		.map((entry) => {
			const { name, description, sourceInfo } = command.parse(entry);
			const { path, scope } = sourceInfo;
			return {
				item: {
					name: name.startsWith(SKILL) ? name.slice(SKILL.length) : name,
					level: level(scope),
					source: path,
					active: true,
					...(description === undefined ? {} : { description }),
				},
				path,
			};
		});
};

export const parseMcpServers = (stdout: string): DiscoveredItem[] =>
	mcpList
		.parse(JSON.parse(stdout))
		.servers.map(({ name, scope, source, enabled }) => ({
			name,
			level: level(scope),
			source,
			active: enabled,
		}));

export const toDiscovery = (
	mcpServers: DiscoveredItem[],
	skills: PiSkill[],
): Discovery => ({ mcpServers, skills: skills.map(({ item }) => item) });

// The arguments that have pi leave out what yaa switched off: an MCP server's
// tools by their names (`mcp__<server>__<tool>`, with `-` made `_`), and the
// skills by loading none but the ones kept. `skills` is what pi would load,
// needed only when a skill is switched off.
export const switchOffArgs = (
	off: { mcpServers: readonly string[]; skills: readonly string[] },
	skills: readonly PiSkill[],
): string[] => [
	...(off.mcpServers.length === 0
		? []
		: [
				"--exclude-tools",
				off.mcpServers
					.map((name) => `mcp__${name.replaceAll("-", "_")}__*`)
					.join(","),
			]),
	...(off.skills.length === 0
		? []
		: [
				"--no-skills",
				...skills
					.filter(({ item }) => !off.skills.includes(item.name))
					.flatMap(({ path }) => ["--skill", path]),
			]),
];
