import { describe, expect, it } from "vitest";
import {
	parseMcpServers,
	parseSkills,
	switchOffArgs,
	toDiscovery,
} from "../cli.ts";

// As Pi 1.7.0 prints them.
const MCP_LIST = JSON.stringify({
	servers: [
		{
			name: "jira",
			scope: "global",
			source: "/home/me/.pi/agent/mcp.json",
			enabled: true,
			exposure: "codemode",
			transport: "https://mcp.atlassian.com/v2/mcp",
			state: "connected",
			tools: ["getJiraIssue"],
		},
		{
			name: "dev-db",
			scope: "project",
			source: "/repo/.pi/mcp.json",
			enabled: false,
			exposure: "codemode",
			transport: "node db.js",
			state: "disabled",
			tools: [],
		},
	],
});

const command = (
	name: string,
	source: string,
	path: string,
	scope: string,
) => ({
	name,
	description: `About ${name}`,
	source,
	sourceInfo: { path, source: "auto", scope, origin: "top-level" },
});

const COMMANDS = [
	JSON.stringify({ type: "extension_ui_request", id: "u1", method: "notify" }),
	JSON.stringify({
		type: "response",
		command: "get_commands",
		success: true,
		data: {
			commands: [
				command("mcp", "extension", "builtin:mcp", "temporary"),
				command("fix-tests", "prompt", "/repo/.pi/prompts/fix.md", "project"),
				command(
					"skill:greet",
					"skill",
					"/repo/.agents/skills/greet/SKILL.md",
					"project",
				),
				command(
					"skill:pdf",
					"skill",
					"/home/me/.pi/agent/skills/pdf/SKILL.md",
					"user",
				),
			],
		},
	}),
	"",
].join("\n");

describe("parseMcpServers", () => {
	it("reads each server's level, file and state", () => {
		expect(parseMcpServers(MCP_LIST)).toEqual([
			{
				name: "jira",
				level: "user",
				source: "/home/me/.pi/agent/mcp.json",
				active: true,
			},
			{
				name: "dev-db",
				level: "worktree",
				source: "/repo/.pi/mcp.json",
				active: false,
			},
		]);
	});
});

describe("parseSkills", () => {
	it("reads the skills among the commands, without their prefix", () => {
		const skills = parseSkills(COMMANDS);
		expect(skills).toEqual([
			{
				item: {
					name: "greet",
					level: "worktree",
					source: "/repo/.agents/skills/greet/SKILL.md",
					active: true,
					description: "About skill:greet",
				},
				path: "/repo/.agents/skills/greet/SKILL.md",
			},
			{
				item: {
					name: "pdf",
					level: "user",
					source: "/home/me/.pi/agent/skills/pdf/SKILL.md",
					active: true,
					description: "About skill:pdf",
				},
				path: "/home/me/.pi/agent/skills/pdf/SKILL.md",
			},
		]);
		expect(toDiscovery([], skills).skills.map(({ name }) => name)).toEqual([
			"greet",
			"pdf",
		]);
	});

	it("fails without the answer to its request", () => {
		expect(() => parseSkills('{"type":"agent_start"}\n')).toThrow();
	});
});

describe("switchOffArgs", () => {
	const skills = parseSkills(COMMANDS);

	it("adds nothing when nothing is off", () => {
		expect(switchOffArgs({ mcpServers: [], skills: [] }, skills)).toEqual([]);
	});

	it("leaves out a server's tools by the names pi gives them", () => {
		expect(
			switchOffArgs({ mcpServers: ["jira", "dev-db"], skills: [] }, []),
		).toEqual(["--exclude-tools", "mcp__jira__*,mcp__dev_db__*"]);
	});

	it("loads only the skills kept", () => {
		expect(switchOffArgs({ mcpServers: [], skills: ["pdf"] }, skills)).toEqual([
			"--no-skills",
			"--skill",
			"/repo/.agents/skills/greet/SKILL.md",
		]);
	});
});
