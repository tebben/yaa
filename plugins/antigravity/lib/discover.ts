import { errorMessage } from "@yaa/contracts/errors";
import type { DiscoveredItem, Discovery, PluginContext } from "@yaa/plugin-api";
import * as z from "zod";

// What Antigravity CLI loads for a session, read from its config and skill
// folders (Antigravity CLI 1.5.20). Built-in and plugin customizations are not
// listed.

type UserFiles = Pick<PluginContext["userFiles"], "read" | "readDir">;

const mcpConfig = z.object({
	mcpServers: z
		.record(
			z.string(),
			z.object({ disabled: z.boolean().optional() }).optional(),
		)
		.optional(),
});

const readJson = async <T extends z.ZodType>(
	files: UserFiles,
	path: string,
	schema: T,
): Promise<z.output<T> | undefined> => {
	const text = await files.read(path);
	// Antigravity CLI creates an empty mcp_config.json when no servers are set.
	if (text === undefined || text.trim() === "") return undefined;
	try {
		return schema.parse(JSON.parse(text));
	} catch (error) {
		const reason = errorMessage(error);
		throw new Error(`Cannot read ${path}: ${reason}`);
	}
};

// The `description` field of a SKILL.md front matter, including a folded or
// literal block scalar on the following indented lines.
const skillDescription = (text: string): string | undefined => {
	const matter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
	if (matter === undefined) return undefined;
	const match = /^description:[ \t]*(.*)$/m.exec(matter);
	if (match === null) return undefined;
	const value = match[1]?.trim() ?? "";
	if (/^[>|][+-]?$/.test(value)) {
		const rest = matter.slice(match.index + match[0].length);
		const lines: string[] = [];
		for (const line of rest.split(/\r?\n/).slice(1)) {
			if (/^[ \t]+\S/.test(line)) lines.push(line.trim());
			else if (line.trim() !== "") break;
		}
		return lines.length > 0 ? lines.join(" ") : undefined;
	}
	return value === "" ? undefined : value.replace(/^(["'])(.*)\1$/, "$2");
};

const MCP_CONFIG = "~/.gemini/config/mcp_config.json";

export const discover = async (
	files: UserFiles,
	{ cwd }: { cwd: string },
): Promise<Discovery> => {
	const config = await readJson(files, MCP_CONFIG, mcpConfig);
	const mcpServers: DiscoveredItem[] = Object.entries(
		config?.mcpServers ?? {},
	).map(([name, server]) => ({
		name,
		level: "user",
		source: MCP_CONFIG,
		active: server?.disabled !== true,
	}));

	const scanSkills = async (
		folder: string,
		level: DiscoveredItem["level"],
	): Promise<DiscoveredItem[]> => {
		const entries = await files.readDir(folder);
		const found = await Promise.all(
			entries
				.filter((entry) => entry.folder)
				.map(async ({ name }) => {
					const source = `${folder}/${name}`;
					const text = await files.read(`${source}/SKILL.md`);
					if (text === undefined) return [];
					const description = skillDescription(text);
					return [
						{
							name,
							level,
							source,
							active: true,
							...(description === undefined ? {} : { description }),
						},
					];
				}),
		);
		return found.flat();
	};

	const skills = (
		await Promise.all([
			scanSkills("~/.gemini/config/skills", "user"),
			scanSkills("~/.agents/skills", "user"),
			scanSkills(`${cwd}/.agents/skills`, "worktree"),
			scanSkills(`${cwd}/.agent/skills`, "worktree"),
		])
	).flat();

	return { mcpServers, skills };
};
