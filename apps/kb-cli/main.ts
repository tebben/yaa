// yaa-kb: the knowledge base from the command line, and an MCP server for
// MCP clients outside yaa (docs/spec/16-knowledge-base.md, Without yaa).
// It talks to yaa's core over its socket, and starts the core without a
// window when none runs (docs/decisions/0018-core-transport-messageport.md).
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { type Client, createClient } from "@yaa/contracts/client";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type KbUserProtocol,
	kbUserProtocol,
} from "@yaa/contracts/kb-protocol";
import type { ServiceFile } from "@yaa/contracts/process-control";
import {
	openConnection,
	openSocket,
	runningService,
	waitForService,
} from "@yaa/service-client";
import * as z from "zod";
import { type KbCommand, parseCommand, USAGE } from "./command.ts";
import { formatSearch, formatSources, formatSpaces } from "./format.ts";

const START_WAIT_MS = 30_000;

// Where yaa keeps its data, as Electron names it for the app "yaa"; the
// command yaa installs names it in YAA_DATA_DIR.
const dataDir = (): string => {
	const named = process.env["YAA_DATA_DIR"];
	if (named !== undefined) return named;
	const home = homedir();
	switch (process.platform) {
		case "darwin":
			return join(home, "Library", "Application Support", "yaa");
		case "win32":
			return join(
				process.env["APPDATA"] ?? join(home, "AppData", "Roaming"),
				"yaa",
			);
		default:
			return join(
				process.env["XDG_CONFIG_HOME"] ?? join(home, ".config"),
				"yaa",
			);
	}
};

// The running core, or one started now: yaa in the background, by the
// command the installed yaa-kb names in YAA_APP, as a JSON list.
const service = async (): Promise<ServiceFile> => {
	const dir = dataDir();
	const running = await runningService(dir);
	if (running !== undefined) return running;
	const app = process.env["YAA_APP"];
	if (app === undefined) {
		throw new Error(
			"yaa's core is not running. Open yaa, or install yaa-kb from Settings › Background, which starts it for you.",
		);
	}
	const [program, ...args] = z
		.tuple([z.string()])
		.rest(z.string())
		.parse(JSON.parse(app));
	// yaa-kb runs in Node mode; yaa must not.
	const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
	spawn(program, [...args, "--background"], {
		detached: true,
		windowsHide: true,
		stdio: "ignore",
		env,
	}).unref();
	const started = await waitForService(dir, START_WAIT_MS);
	if (started === undefined) {
		throw new Error("yaa's core did not start within 30 seconds");
	}
	return started;
};

// MCP on stdio, carried to the core, which serves it.
const mcp = async () => {
	const socket = await openSocket(await service(), "mcp");
	process.stdin.pipe(socket).pipe(process.stdout);
	socket.on("close", () => process.stdin.destroy());
	socket.on("error", (error) => {
		console.error(`yaa's core is not reachable: ${error.message}`);
		process.exitCode = 1;
	});
};

const run = async (command: KbCommand): Promise<string> => {
	if (command.kind === "help") return USAGE;
	if (command.kind === "status") {
		const running = await runningService(dataDir());
		return running === undefined
			? `yaa's core is not running (data in ${dataDir()}).`
			: `yaa's core runs as process ${running.pid} (data in ${dataDir()}).`;
	}
	const client = createClient(kbUserProtocol);
	const port = await openConnection(await service(), "kb");
	client.attach(port);
	try {
		switch (command.kind) {
			case "spaces":
				return formatSpaces((await client.request("kb.spaces", {})).spaces);
			case "sources":
				return formatSources((await client.request("kb.sources", {})).sources);
			case "search": {
				const result = await client.request("kb.search", {
					query: command.query,
					limit: command.limit,
					...(command.spaces.length > 0 ? { spaces: command.spaces } : {}),
				});
				return command.json
					? JSON.stringify(result, null, 2)
					: formatSearch(result);
			}
			case "get": {
				const { document, blocks } = await client.request("kb.document", {
					id: command.document,
				});
				const text = blocks
					.filter(
						(block) => command.page === null || block.page === command.page,
					)
					.map((block) =>
						block.type === "heading"
							? `${"#".repeat(block.level)} ${block.text}`
							: block.text,
					)
					.join("\n\n");
				return `${document.title}\n\n${text}`;
			}
			case "add":
				return (
					await Promise.all(
						command.paths.map((path) => add(client, command, path)),
					)
				).join("\n");
			case "mcp":
				throw new Error("The MCP server runs on stdio");
			case "sync":
				await client.request("kb.source.sync", { id: command.source });
				return `Reading source ${command.source} again; yaa's Knowledge section shows how it goes.`;
		}
	} finally {
		client.close();
		port.close();
	}
};

const add = async (
	client: Client<KbUserProtocol>,
	command: Extract<KbCommand, { kind: "add" }>,
	given: string,
): Promise<string> => {
	const path = resolve(given.replace(/^~(?=$|\/)/, homedir()));
	if ((await stat(path)).isDirectory()) {
		const { source } = await client.request("kb.source.add", {
			kind: "folder",
			ref: path,
			name: basename(path),
			space: command.space,
			mode: command.watch ? "watch" : "once",
		});
		return `Source ${source.id}: ${path} into ${command.space}${command.watch ? ", kept in sync" : ""}`;
	}
	const { documents } = await client.request("kb.ingest.files", {
		space: command.space,
		paths: [path],
	});
	return `Document ${documents.join(", ")}: ${path} into ${command.space}`;
};

try {
	const command = parseCommand(process.argv.slice(2));
	if (command.kind === "mcp") await mcp();
	else console.log(await run(command));
} catch (error) {
	console.error(errorMessage(error));
	process.exitCode = 1;
}
