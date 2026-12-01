import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import { YAA_SERVER } from "@yaa/contracts/agent-context";
import type { LogRecord } from "@yaa/contracts/log";
import { pluginId } from "@yaa/contracts/plugin-manifest";
import type { PluginCheck } from "@yaa/contracts/plugins";
import * as z from "zod";
import { pluginGuide } from "./plugin-guide.ts";
import { checkReport, pluginLogLines } from "./plugin-report.ts";
import { pluginTemplate } from "./plugin-template.ts";
import { checkTypes } from "./type-check.ts";

export type PluginToolsOptions = {
	// The user's plugins, where new ones are made.
	userDir: string;
	// The packages a plugin imports, whose types are the API's reference.
	modulesDir: string;
	// Builds and reloads a plugin of the user's, and says how it went.
	check(id: string): Promise<PluginCheck>;
	// The ids of the plugins loaded.
	loaded(): readonly string[];
	logs(): readonly LogRecord[];
};

const API_FILES = { backend: "index.ts", ui: "ui.ts" } as const;

const text = (value: string) => ({
	content: [{ type: "text" as const, text: value }],
});

const INSTRUCTIONS =
	"yaa, the app this session runs in, can be extended with plugins. When the user asks for a yaa plugin, panel or command, read plugin_api_reference first.";

// The tools with which an agent writes a plugin of the user's
// (docs/spec/03-plugins.md).
export const createPluginTools = ({
	userDir,
	modulesDir,
	check,
	loaded,
	logs,
}: PluginToolsOptions) => {
	const server = new McpServer(
		{ name: YAA_SERVER, version: "1.0.0" },
		{ instructions: INSTRUCTIONS },
	);

	const report = async (id: string) => {
		const found = await check(id);
		const errors =
			found.state === "loaded" ? await checkTypes(found.path, modulesDir) : [];
		return checkReport(id, found, errors);
	};

	server.registerTool(
		"plugin_scaffold",
		{
			description:
				"Creates a new yaa plugin in the user's plugin folder, with a working command and panel to change into what is wanted.",
			inputSchema: z.object({
				id: pluginId.describe("Lower-case letters, digits and -"),
				title: z.string().min(1).describe("The name the user sees"),
			}),
		},
		async ({ id, title }) => {
			if (loaded().includes(id)) {
				throw new Error(`There is already a plugin ${id}`);
			}
			const dir = join(userDir, id);
			// Fails where the folder is there already, so nothing is overwritten.
			await mkdir(dir);
			const files = pluginTemplate(id, title);
			for (const [name, contents] of Object.entries(files)) {
				const file = join(dir, name);
				await mkdir(dirname(file), { recursive: true });
				await writeFile(file, contents);
			}
			return text(
				`Created ${dir} with ${Object.keys(files).join(", ")}.\n\n${await report(id)}`,
			);
		},
	);

	server.registerTool(
		"plugin_api_reference",
		{
			description:
				"How to write a yaa plugin and what its API offers. Read the guide before writing one.",
			inputSchema: z.object({
				part: z
					.enum(["guide", "backend", "ui"])
					.default("guide")
					.describe(
						"guide: how plugins work. backend: the types main.ts gets. ui: the types views get.",
					),
			}),
			annotations: { readOnlyHint: true },
		},
		async ({ part }) => {
			if (part === "guide") return text(pluginGuide(userDir, modulesDir));
			const file = join(modulesDir, "@yaa/plugin-api", API_FILES[part]);
			return text(`// ${file}\n${await readFile(file, "utf8")}`);
		},
	);

	server.registerTool(
		"plugin_validate",
		{
			description:
				"Builds and reloads one of the user's plugins and reports manifest, type, build, activation and UI errors. Call it after editing.",
			inputSchema: z.object({ id: pluginId }),
		},
		async ({ id }) => text(await report(id)),
	);

	server.registerTool(
		"plugin_logs",
		{
			description: "The latest lines logged by or about a plugin.",
			inputSchema: z.object({
				id: pluginId,
				lines: z.number().int().min(1).max(500).default(50),
			}),
			annotations: { readOnlyHint: true },
		},
		async ({ id, lines }) =>
			text(pluginLogLines(id, logs(), lines).join("\n") || "Nothing logged."),
	);

	return server;
};
