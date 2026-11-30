import { describe, expect, it } from "vitest";
import { discover } from "../discovery.ts";

const files = (contents: Record<string, string>) => ({
	read: async (path: string) => contents[path],
	readDir: async (folder: string) =>
		[
			...new Set(
				Object.keys(contents)
					.filter((path) => path.startsWith(`${folder}/`))
					.map((path) => path.slice(folder.length + 1).split("/")[0] ?? ""),
			),
		].map((name) => ({ name, folder: true })),
});

const folders = { cwd: "/trees/fix" };

describe("discover", () => {
	it("lists global MCP servers and respects disabled entries", async () => {
		const { mcpServers } = await discover(
			files({
				"~/.gemini/config/mcp_config.json": JSON.stringify({
					mcpServers: {
						docs: { command: "docs-mcp" },
						old: { command: "old-mcp", disabled: true },
					},
				}),
			}),
			folders,
		);

		expect(mcpServers).toEqual([
			{
				name: "docs",
				level: "user",
				source: "~/.gemini/config/mcp_config.json",
				active: true,
			},
			{
				name: "old",
				level: "user",
				source: "~/.gemini/config/mcp_config.json",
				active: false,
			},
		]);
	});

	it("discovers user and worktree skills with inline and block descriptions", async () => {
		const { skills } = await discover(
			files({
				"~/.gemini/config/skills/deploy/SKILL.md":
					'---\nname: deploy\ndescription: "Ships a release"\n---\n',
				"~/.agents/skills/orca-cli/SKILL.md":
					"---\nname: orca-cli\ndescription: >-\n  Operate Orca worktrees\n  through the CLI.\n---\n",
				"~/.agents/skills/empty/notes.md": "",
				"/trees/fix/.agents/skills/review/SKILL.md": "No front matter",
			}),
			folders,
		);

		expect(skills).toEqual([
			{
				name: "deploy",
				level: "user",
				source: "~/.gemini/config/skills/deploy",
				description: "Ships a release",
				active: true,
			},
			{
				name: "orca-cli",
				level: "user",
				source: "~/.agents/skills/orca-cli",
				description: "Operate Orca worktrees through the CLI.",
				active: true,
			},
			{
				name: "review",
				level: "worktree",
				source: "/trees/fix/.agents/skills/review",
				active: true,
			},
		]);
	});

	it("treats an empty mcp_config.json as no servers", async () => {
		const { mcpServers } = await discover(
			files({ "~/.gemini/config/mcp_config.json": "" }),
			folders,
		);
		expect(mcpServers).toEqual([]);
	});

	it("fails on a config file it cannot read, naming it", async () => {
		await expect(
			discover(files({ "~/.gemini/config/mcp_config.json": "{" }), folders),
		).rejects.toThrow("~/.gemini/config/mcp_config.json");
	});
});
