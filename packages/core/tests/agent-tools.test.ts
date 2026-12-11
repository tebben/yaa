import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createLogger, type LogRecord } from "@yaa/contracts/log";
import {
	type PluginProvider,
	pluginManifest,
} from "@yaa/contracts/plugin-manifest";
import type { FinishAction, Project, Worktree } from "@yaa/contracts/projects";
import type { AgentReport } from "@yaa/contracts/providers";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { afterEach, describe, expect, it } from "vitest";
import * as z from "zod";
import {
	checkReport,
	createToolServer,
	createWorktreeTools,
	createYaaTools,
	pluginLogLines,
	pluginTemplate,
	pluginTools,
	type ToolContext,
	typeErrors,
} from "../agent-tools.ts";
import type { SessionInfo } from "../agents.ts";
import type { SetupState } from "../projects.ts";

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
			bridge: async (_worktree, socket) => ({
				command: process.execPath,
				args: [fileURLToPath(import.meta.resolve("@yaa/core/mcp-bridge"))],
				env: {},
				socket,
			}),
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
	const agent = async (launch: ReturnType<typeof start>["open"]) => {
		const { server, close } = await launch({
			worktree: "worktree",
			sessionId: "chat",
		});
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
		const { child, send, reply, close } = await agent(server.open);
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

describe("createWorktreeTools", () => {
	const closers: (() => void)[] = [];
	afterEach(() => {
		for (const close of closers.splice(0)) close();
	});

	const providerList: PluginProvider[] = [
		{
			id: "claude",
			title: "Claude Code",
			icon: "icon.svg",
			capabilities: ["resume", "effort"],
		},
		{
			id: "antigravity",
			title: "Antigravity",
			icon: "icon.svg",
			capabilities: ["resume", "effort"],
		},
	];

	const setup = (options?: {
		reports?: Record<string, AgentReport>;
		inspectDelayMs?: number;
		setupState?: SetupState;
		setupProblem?: string;
		startChatError?: string;
		deferStartChatError?: boolean;
	}) => {
		const mainWt: Worktree = {
			id: "w0",
			branch: "main",
			path: "/repo",
			index: 0,
			settled: false,
		};
		const currentWt: Worktree = {
			id: "w1",
			branch: "feat",
			path: "/wt/feat",
			index: 1,
			settled: false,
		};
		const worktrees: Worktree[] = [mainWt, currentWt];
		const project: Project = {
			id: "p1",
			name: "yaa",
			path: "/repo",
			defaultBranch: "main",
			worktrees,
		};
		const activeStates: Record<string, WorktreeState> = { w1: "running" };
		const createdCalls: { project: string; branch: string; base: string }[] =
			[];
		const rollbackCalls: {
			id: string;
			action: FinishAction;
			force: boolean;
		}[] = [];
		const startedChats: {
			worktree: string;
			provider: string;
			config: unknown;
			chatId: string;
		}[] = [];
		const startErrors: {
			worktree: string;
			provider: string;
			message: string;
		}[] = [];
		const prompts: { sessionId: string; text: string }[] = [];
		const inspectCounts: Record<string, number> = {};
		const logs: LogRecord[] = [];
		let resolveSetupDone: (result: { problem?: string }) => void = () => {};
		const setupDonePromise = new Promise<{ problem?: string }>((resolve) => {
			resolveSetupDone = resolve;
		});
		const reports: Record<string, AgentReport> = options?.reports ?? {
			claude: {
				state: "connected",
				version: "2.1",
				model: "default",
				models: [
					{ value: "default", label: "Default" },
					{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
					{ value: "claude-opus-4-6", label: "Claude Opus 4.6" },
				],
			},
			antigravity: {
				state: "connected",
				version: "1.5",
				model: "orchestrator-neon",
				models: [
					{ value: "orchestrator-neon", label: "Orchestrator (Neon)" },
					{ value: "gemini-3-pro-high", label: "Gemini 3 Pro (High)" },
				],
			},
		};
		const sessions = new Map<string, SessionInfo>([
			[
				"s1",
				{
					provider: "claude",
					model: "claude-opus-4-6",
					modelLabel: "Claude Opus 4.6",
					effort: "high",
					models: [
						{ value: "default", label: "Default" },
						{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
						{ value: "claude-opus-4-6", label: "Claude Opus 4.6" },
					],
					configOptions: [
						{ id: "model", category: "model", value: "claude-opus-4-6" },
						{
							id: "effort",
							category: "thought_level",
							value: "high",
							choices: [
								{ value: "low", label: "Low" },
								{ value: "medium", label: "Medium" },
								{ value: "high", label: "High" },
							],
						},
					],
					promptCount: 1,
				},
			],
		]);

		let nextWt = 2;
		let nextChat = 2;
		const handle = createWorktreeTools({
			projectOf(worktree) {
				const found = worktrees.find(({ id }) => id === worktree);
				if (found === undefined) throw new Error(`No worktree ${worktree}`);
				return { project, worktree: found };
			},
			states: () => activeStates,
			async createWorktree(params) {
				createdCalls.push(params);
				const id = `w${nextWt++}`;
				const wt: Worktree = {
					id,
					branch: params.branch || params.base,
					path: `/wt/${params.branch || params.base}`,
					index: nextWt,
					settled: false,
				};
				worktrees.push(wt);
				return { worktree: wt };
			},
			async rollbackWorktree(id, action, force) {
				rollbackCalls.push({ id, action, force });
				const idx = worktrees.findIndex((one) => one.id === id);
				if (idx !== -1) worktrees.splice(idx, 1);
				return {};
			},
			setupStatus() {
				const state = options?.setupState;
				if (state === undefined) return undefined;
				return {
					state: Promise.resolve(state),
					done:
						state === "failed"
							? Promise.resolve({
									problem: options?.setupProblem ?? "bad .yaa/worktree.json",
								})
							: state === "running"
								? setupDonePromise
								: Promise.resolve({}),
				};
			},
			sessionInfo: (sessionId) => sessions.get(sessionId),
			providers: () => providerList,
			async inspect(provider) {
				inspectCounts[provider] = (inspectCounts[provider] ?? 0) + 1;
				if (options?.inspectDelayMs !== undefined) {
					await new Promise((resolve) =>
						setTimeout(resolve, options.inspectDelayMs),
					);
				}
				return (
					reports[provider] ?? { state: "missing", problem: "not installed" }
				);
			},
			async startChat(worktree, provider, config) {
				if (
					options?.startChatError !== undefined &&
					(options.deferStartChatError !== true ||
						options.setupState === "running")
				) {
					throw new Error(options.startChatError);
				}
				const chatId = `s${nextChat++}`;
				startedChats.push({ worktree, provider, config, chatId });
				const report = reports[provider];
				const resolvedModel =
					config?.model ??
					(report?.state === "connected" ? report.model : undefined);
				sessions.set(chatId, {
					provider,
					...(resolvedModel === undefined ? {} : { model: resolvedModel }),
					...(config?.modelLabel === undefined
						? {}
						: { modelLabel: config.modelLabel }),
					...(config?.effort === undefined ? {} : { effort: config.effort }),
					models: report?.state === "connected" ? report.models : [],
					configOptions: [],
					promptCount: 0,
				});
				return chatId;
			},
			async promptChat(sessionId, text) {
				prompts.push({ sessionId, text });
				const existing = sessions.get(sessionId);
				if (existing !== undefined) existing.promptCount += 1;
			},
			reportStartError(worktree, provider, message) {
				startErrors.push({ worktree, provider, message });
			},
			isWorktreeInUse: (id) =>
				worktrees.some((one) => one.id === id && !one.settled),
			log: createLogger((record) => logs.push(record), "core"),
		});

		const connect = async (context: ToolContext) => {
			const stdin = new PassThrough();
			const stdout = new PassThrough();
			const mcp = createYaaTools([handle.tools])(context);
			await mcp.connect(new StdioServerTransport(stdin, stdout));
			closers.push(() => {
				stdin.end();
				void mcp.close();
			});
			const replies = createInterface({ input: stdout })[
				Symbol.asyncIterator
			]();
			let nextId = 1;
			const send = (message: object) =>
				stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
			const reply = async () =>
				JSON.parse(String((await replies.next()).value));
			send({
				id: nextId++,
				method: "initialize",
				params: {
					protocolVersion: "2025-06-18",
					capabilities: {},
					clientInfo: { name: "test", version: "1" },
				},
			});
			await reply();
			send({ method: "notifications/initialized" });
			const callReplySchema = z.object({
				result: z.object({
					isError: z.boolean().optional(),
					content: z
						.array(z.object({ text: z.string().optional() }))
						.optional(),
				}),
			});
			const call = async (name: string, args: Record<string, unknown> = {}) => {
				send({
					id: nextId++,
					method: "tools/call",
					params: { name, arguments: args },
				});
				const { result } = callReplySchema.parse(await reply());
				return {
					isError: result.isError === true,
					text: result.content?.[0]?.text ?? "",
				};
			};
			return { call };
		};

		return {
			handle,
			connect,
			worktrees,
			sessions,
			reports,
			createdCalls,
			rollbackCalls,
			startedChats,
			startErrors,
			prompts,
			inspectCounts,
			logs,
			resolveSetupDone: (res: { problem?: string }) => resolveSetupDone(res),
		};
	};

	it("lists the project's worktrees with states and current marker", async () => {
		const env = setup();
		const { call } = await env.connect({ worktree: "w1", sessionId: "s1" });
		const res = await call("worktree_list");
		expect(res.isError).toBe(false);
		expect(res.text).toContain("Project: yaa (default branch: main)");
		expect(res.text).toContain("- main | path: /repo | state: idle");
		expect(res.text).toContain(
			"- feat | path: /wt/feat | state: running (current)",
		);
	});

	it("lists agents and caches only connected providers", async () => {
		const env = setup({
			reports: {
				claude: {
					state: "connected",
					version: "2.1",
					model: "default",
					models: [{ value: "default", label: "Default" }],
				},
				antigravity: {
					state: "signed-out",
					version: "1.5",
					how: "Run agy acp --login",
				},
			},
		});
		const { call } = await env.connect({ worktree: "w1", sessionId: "s1" });
		const first = await call("worktree_agents");
		expect(first.text).toContain("Current chat: provider=claude");
		expect(first.text).toContain("claude (Claude Code): connected");
		expect(first.text).toContain("antigravity (Antigravity): signed-out");
		expect(env.inspectCounts).toEqual({ claude: 1, antigravity: 1 });

		env.reports["antigravity"] = {
			state: "connected",
			version: "1.5",
			model: "orchestrator-neon",
			models: [{ value: "orchestrator-neon", label: "Orchestrator (Neon)" }],
		};
		const second = await call("worktree_agents");
		expect(second.text).toContain("Orchestrator (Neon)");
		expect(env.inspectCounts).toEqual({ claude: 1, antigravity: 2 });
	});

	it("inherits caller config by default and supports natural overrides", async () => {
		const env = setup();
		const { call } = await env.connect({ worktree: "w1", sessionId: "s1" });

		const inherited = await call("worktree_create", {
			branch: "feat/a",
			prompt: "Implement A",
		});
		expect(inherited.isError).toBe(false);
		expect(inherited.text).toContain("Status: running.");
		expect(env.startedChats[0]).toMatchObject({
			worktree: "w2",
			provider: "claude",
			config: {
				model: "claude-opus-4-6",
				effort: "high",
				effortExplicit: false,
			},
		});
		expect(env.prompts[0]).toEqual({ sessionId: "s2", text: "Implement A" });

		const overridden = await call("worktree_create", {
			branch: "feat/b",
			model: "neon orchestrator",
			prompt: "Implement B",
		});
		expect(overridden.isError).toBe(false);
		expect(env.startedChats[1]).toMatchObject({
			worktree: "w3",
			provider: "antigravity",
			config: {
				model: "orchestrator-neon",
				modelLabel: "Orchestrator (Neon)",
			},
		});
	});

	it("validates targets before creating a worktree and rolls back failed immediate starts", async () => {
		const badTarget = setup();
		const { call: badCall } = await badTarget.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		const invalid = await badCall("worktree_create", {
			branch: "feat/bad",
			model: "nonexistent-model",
			prompt: "Go",
		});
		expect(invalid.isError).toBe(true);
		expect(badTarget.createdCalls).toHaveLength(0);

		const invalidEffort = await badCall("worktree_create", {
			branch: "feat/bad-effort",
			effort: "extreme",
			prompt: "Go",
		});
		expect(invalidEffort.isError).toBe(true);
		expect(badTarget.createdCalls).toHaveLength(0);

		const failStart = setup({ startChatError: "agent crashed" });
		const { call: failCall } = await failStart.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		const rolledBack = await failCall("worktree_create", {
			branch: "feat/new-branch",
			prompt: "Go",
		});
		expect(rolledBack.isError).toBe(true);
		expect(rolledBack.text).toContain("agent crashed");
		expect(failStart.rollbackCalls).toEqual([
			{ id: "w2", action: "deleteBranch", force: true },
		]);

		const keepExistingBranch = await failCall("worktree_create", {
			branch: "",
			base: "existing-branch",
			prompt: "Go",
		});
		expect(keepExistingBranch.isError).toBe(true);
		expect(failStart.rollbackCalls[1]).toEqual({
			id: "w3",
			action: "remove",
			force: true,
		});
	});

	it("waits for running setup steps before starting chat, and skips if setup fails or worktree settles", async () => {
		const runningEnv = setup({ setupState: "running" });
		const { call: runCall } = await runningEnv.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		const pending = await runCall("worktree_create", {
			branch: "feat/setup",
			prompt: "Build after setup",
		});
		expect(pending.isError).toBe(false);
		expect(pending.text).toContain("Status: waiting_for_setup.");
		expect(runningEnv.startedChats).toHaveLength(0);

		runningEnv.resolveSetupDone({});
		await new Promise((resolve) => setImmediate(resolve));
		expect(runningEnv.startedChats).toHaveLength(1);
		expect(runningEnv.prompts[0]).toEqual({
			sessionId: "s2",
			text: "Build after setup",
		});

		const failedSetupEnv = setup({
			setupState: "failed",
			setupProblem: "bad .yaa/worktree.json",
		});
		const { call: failSetupCall } = await failedSetupEnv.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		const failedRes = await failSetupCall("worktree_create", {
			branch: "feat/bad-setup",
			prompt: "Should not run",
		});
		expect(failedRes.isError).toBe(false);
		expect(failedRes.text).toContain("setup failed");
		expect(failedSetupEnv.startedChats).toHaveLength(0);

		const settledEnv = setup({ setupState: "running" });
		const { call: settledCall } = await settledEnv.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		await settledCall("worktree_create", {
			branch: "feat/settled",
			prompt: "Should skip",
		});
		const createdWt = settledEnv.worktrees.find(({ id }) => id === "w2");
		if (createdWt !== undefined) createdWt.settled = true;
		settledEnv.resolveSetupDone({});
		await new Promise((resolve) => setImmediate(resolve));
		expect(settledEnv.startedChats).toHaveLength(0);
	});

	it("blocks a spawned chat from creating another worktree until the user sends a follow-up prompt", async () => {
		const env = setup();
		const { call: parentCall } = await env.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		await parentCall("worktree_create", {
			branch: "feat/child",
			prompt: "Child task",
		});

		const { call: childCall } = await env.connect({
			worktree: "w2",
			sessionId: "s2",
		});
		const blocked = await childCall("worktree_create", {
			branch: "feat/grandchild",
			prompt: "Recursion",
		});
		expect(blocked.isError).toBe(true);
		expect(blocked.text).toContain("Ask the user to confirm");

		const childSession = env.sessions.get("s2");
		if (childSession !== undefined) childSession.promptCount = 2;
		const allowed = await childCall("worktree_create", {
			branch: "feat/grandchild",
			prompt: "User confirmed",
		});
		expect(allowed.isError).toBe(false);
		expect(env.startedChats).toHaveLength(2);
	});

	it("deduplicates concurrent provider inspections, rejects signed-out targets, rejects blank prompts, and surfaces deferred start errors", async () => {
		const concurrent = setup({ inspectDelayMs: 10 });
		const { call: concCall } = await concurrent.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		await Promise.all([
			concCall("worktree_agents"),
			concCall("worktree_agents"),
		]);
		expect(concurrent.inspectCounts).toEqual({ claude: 1, antigravity: 1 });

		const signedOutEnv = setup({
			reports: {
				claude: {
					state: "signed-out",
					version: "2.1",
					how: "Run `claude auth login`",
				},
				antigravity: {
					state: "connected",
					version: "1.5",
					model: "orchestrator-neon",
					models: [
						{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
						{ value: "orchestrator-neon", label: "Orchestrator (Neon)" },
					],
				},
			},
		});
		signedOutEnv.sessions.set("s-agy", {
			provider: "antigravity",
			model: "orchestrator-neon",
			modelLabel: "Orchestrator (Neon)",
			models: [
				{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
				{ value: "orchestrator-neon", label: "Orchestrator (Neon)" },
			],
			configOptions: [],
			promptCount: 1,
		});
		const { call: signedOutCall } = await signedOutEnv.connect({
			worktree: "w1",
			sessionId: "s-agy",
		});
		const blankPrompt = await signedOutCall("worktree_create", {
			branch: "feat/blank",
			prompt: "   ",
		});
		expect(blankPrompt.isError).toBe(true);
		const signedOutRes = await signedOutCall("worktree_create", {
			branch: "feat/claude-offline",
			provider: "claude",
			model: "sonnet",
			prompt: "Build it",
		});
		expect(signedOutRes.isError).toBe(true);
		expect(signedOutRes.text).toContain("signed-out");
		expect(signedOutEnv.createdCalls).toHaveLength(0);

		const deferredErrEnv = setup({
			setupState: "running",
			startChatError: "model effort unsupported",
			deferStartChatError: true,
		});
		const { call: deferCall } = await deferredErrEnv.connect({
			worktree: "w1",
			sessionId: "s1",
		});
		const deferred = await deferCall("worktree_create", {
			branch: "feat/defer-err",
			prompt: "Go",
		});
		expect(deferred.isError).toBe(false);
		deferredErrEnv.resolveSetupDone({});
		await new Promise((resolve) => setImmediate(resolve));
		expect(deferredErrEnv.startErrors).toEqual([
			{
				worktree: "w2",
				provider: "claude",
				message: "model effort unsupported",
			},
		]);
	});
});
