import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { createLogger } from "@yaa/contracts/log";
import { pluginManifest } from "@yaa/contracts/plugin-manifest";
import { afterEach, describe, expect, it } from "vitest";
import {
	checkReport,
	createToolServer,
	createYaaTools,
	pluginLogLines,
	pluginTemplate,
	pluginTools,
	typeErrors,
} from "../agent-tools.ts";

describe("pluginTemplate", () => {
	it("makes a manifest yaa loads", () => {
		const manifest = pluginTemplate("todo-list", "TODOs")["plugin.json"];
		expect(pluginManifest.parse(JSON.parse(manifest ?? "")).id).toBe(
			"todo-list",
		);
	});
});

describe("checkReport", () => {
	const loaded = { path: "/p/a", state: "loaded", revision: 2 } as const;

	it("says a plugin runs only when nothing failed", () => {
		expect(checkReport("a", { ...loaded, ui: {} }, [])).toBe(
			"a is built, loaded (revision 2) and free of type errors.",
		);
		const failed = checkReport(
			"a",
			{ ...loaded, buildError: "x.ts:1:1: no", ui: { error: "boom" } },
			["y.ts:2:3: wrong type"],
		);
		expect(failed).toContain("x.ts:1:1: no");
		expect(failed).toContain("boom");
		expect(failed).toContain("y.ts:2:3: wrong type");
		expect(failed).not.toContain("free of type errors");
	});

	it("says so when the window has not shown the UI", () => {
		expect(checkReport("a", loaded, [])).toContain("has not been shown");
	});
});

describe("typeErrors", () => {
	const error = JSON.stringify({
		type: "ERROR",
		filename: "plugin/lib/a.ts",
		start: { line: 0, character: 4 },
		message: "No",
	});

	it("names each error in the plugin's folder, counted from one", () => {
		const output = `1 START "/tmp/w"\n2 ${error}\n3 COMPLETED 1 FILES 1 ERRORS`;
		expect(typeErrors(output, "/tmp/w/plugin", "/plugins/a")).toEqual([
			"/plugins/a/lib/a.ts:1:5: No",
		]);
	});

	it("fails when the check did not run to its end", () => {
		expect(() =>
			typeErrors('1 START "/tmp/w"', "/tmp/w/plugin", "/plugins/a"),
		).toThrow("did not finish");
	});
});

describe("pluginLogLines", () => {
	it("takes the lines by and about one plugin, the latest last", () => {
		const line = (message: string, data?: Record<string, unknown>) => ({
			at: 0,
			level: "info" as const,
			source: "core" as const,
			message,
			...(data === undefined ? {} : { data }),
		});
		const lines = pluginLogLines(
			"a",
			[
				line("old", { plugin: "a" }),
				line("other", { plugin: "b" }),
				line("plugin a activated"),
				line("plugin ab activated"),
				line("mine", { plugin: "a", count: 2 }),
			],
			2,
		);
		expect(lines).toEqual([
			"1970-01-01T00:00:00.000Z info plugin a activated",
			'1970-01-01T00:00:00.000Z info mine {"count":2}',
		]);
	});
});

describe("createToolServer", () => {
	const closers: (() => void)[] = [];
	afterEach(() => {
		for (const close of closers.splice(0)) close();
	});

	const start = () => {
		const server = createToolServer({
			bridge: fileURLToPath(import.meta.resolve("@yaa/core/mcp-bridge")),
			tools: createYaaTools([
				pluginTools({
					userDir: "/none",
					modulesDir: "/none",
					check: async () => ({ path: "/none/a", state: "missing" }),
					loaded: () => [],
					logs: () => [],
				}),
			]),
			log: createLogger(() => undefined, "core"),
		});
		closers.push(server.shutdown);
		return server;
	};

	// The bridge as an agent runs it.
	const agent = (launch: ReturnType<typeof start>["open"]) => {
		const { server, close } = launch("worktree");
		const child = spawn(server.command, server.args, {
			env: {
				...process.env,
				...Object.fromEntries(
					server.env.map(({ name, value }) => [name, value]),
				),
			},
			stdio: ["pipe", "pipe", "inherit"],
		});
		closers.push(() => child.kill());
		const replies = createInterface({ input: child.stdout })[
			Symbol.asyncIterator
		]();
		const send = (message: object) =>
			child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
		const reply = async () => JSON.parse(String((await replies.next()).value));
		return { child, send, reply, close };
	};

	it("serves the tools to a program that has a session's token, until it closes", async () => {
		const server = start();
		const { child, send, reply, close } = agent(server.open);
		send({
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "test", version: "1" },
			},
		});
		expect((await reply()).result.serverInfo.name).toBe("yaa");
		send({ method: "notifications/initialized" });
		send({ id: 2, method: "tools/list" });
		const { tools } = (await reply()).result;
		expect(tools.map(({ name }: { name: string }) => name)).toEqual([
			"plugin_scaffold",
			"plugin_api_reference",
			"plugin_validate",
			"plugin_logs",
		]);
		const ended = new Promise((resolve) => child.on("exit", resolve));
		close();
		await ended;
	});
});
