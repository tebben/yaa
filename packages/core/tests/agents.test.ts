import { tmpdir } from "node:os";
import {
	agent as acpAgent,
	ndJsonStream,
	PROTOCOL_VERSION,
	RequestError,
	type Stream,
} from "@agentclientprotocol/sdk/unstable";
import type { AgentEvent, SessionEvent } from "@yaa/contracts/agent-events";
import { createLogger } from "@yaa/contracts/log";
import { ATTACHMENT_MARK } from "@yaa/contracts/prompt-parts";
import type { ProviderStatus } from "@yaa/contracts/providers";
import { connectFakeAgent } from "@yaa/fake-agent";
import { describe, expect, it } from "vitest";
import {
	claudeActivity,
	createAgentInspector,
	createAgentSessions,
	createOneShot,
	createPromptQueue,
	createScratchAgents,
	gone,
	normalizeQuestion,
	openAcpSession,
	promptContent,
	startAgentOn,
	workUnderWay,
} from "../agents.ts";
import { localMachine } from "../machine.ts";
import type { StateEvent } from "../state.ts";
import {
	type ChatStore,
	createChatStore,
	migrate,
	migrations,
	openDatabase,
} from "../storage.ts";

const log = createLogger(() => {}, "core");

// A session with the fake agent in this process, playing turns without
// delays. `answer` runs on each event, to answer what the turn waits on.
const fakeSession = async (
	answer: (
		event: AgentEvent,
		session: () => Awaited<ReturnType<typeof openAcpSession>>,
	) => void = () => {},
) => {
	const events: AgentEvent[] = [];
	let turnOver: () => void = () => {};
	const session = await openAcpSession({
		agent: {
			stream: connectFakeAgent({ delayScale: 0 }),
			exited: new Promise(() => {}),
		},
		cwd: "/fake",
		log,
		emit(event) {
			events.push(event);
			queueMicrotask(() => answer(event, () => session));
			if (event.type === "turn.end" || event.type === "error") turnOver();
		},
	});
	const turn = (text: string) =>
		new Promise<void>((resolve) => {
			turnOver = resolve;
			session.prompt(text, []);
		});
	return { session, events, turn };
};

describe("openAcpSession with the fake agent", () => {
	it("streams a turn as normalized events, waiting for answers", async () => {
		const { events, turn } = await fakeSession((event, session) => {
			if (event.type === "permission") {
				session().answerPermission(event.requestId, "allow");
			}
			if (event.type === "question") {
				session().answerQuestion(event.requestId, {
					action: "accept",
					values: { farewell: "keep" },
				});
			}
		});
		await turn("Make the greeting friendlier");

		const types = events.map(({ type }) => type);
		expect(types.slice(0, 4)).toEqual([
			"commands",
			"capabilities",
			"config",
			"prompt",
		]);
		expect(types).toContain("thinking");
		expect(types).toContain("plan");
		expect(types.indexOf("permission.resolved")).toBeGreaterThan(
			types.indexOf("permission"),
		);
		expect(events).toContainEqual({
			type: "permission.resolved",
			requestId: "0",
			optionId: "allow",
		});
		expect(events).toContainEqual({
			type: "question.resolved",
			requestId: "1",
			action: "accept",
		});
		expect(events.at(-1)).toMatchObject({
			type: "turn.end",
			stopReason: "end_turn",
			tokens: { input: 1800, output: 550, total: 14_350 },
		});
		const message = events
			.flatMap((event) => (event.type === "message" ? event.text : []))
			.join("");
		expect(message).toContain("Hi there!");
	});

	it("sends words typed for a choice to the agent as its answer", async () => {
		const { events, turn } = await fakeSession((event, session) => {
			if (event.type === "question") {
				session().answerQuestion(event.requestId, {
					action: "accept",
					values: {
						question_0_custom: "Ask me",
						question_1: ["composer"],
						question_1_other: "In a toast",
					},
				});
			}
		});
		await turn("/ask");
		const message = events
			.flatMap((event) => (event.type === "message" ? event.text : []))
			.join("");
		expect(message).toContain(
			"question_0_custom: Ask me; question_1: composer, In a toast",
		);
	});

	it("follows the options the agent reports after a change", async () => {
		const { session, events } = await fakeSession();
		await session.setConfig("model", "fake-small");
		const config = events.findLast(({ type }) => type === "config");
		expect(
			config?.type === "config" && config.options.map(({ id }) => id),
		).toEqual(["model", "mode"]);
	});

	it("adds a Bypass choice and auto-approves permissions when clientBypass is set", async () => {
		const events: AgentEvent[] = [];
		let done = () => {};
		const session = await openAcpSession({
			agent: {
				stream: connectFakeAgent({ delayScale: 0 }),
				exited: new Promise(() => {}),
			},
			cwd: "/repo",
			clientBypass: { option: "mode", underlying: ["auto"] },
			log,
			emit: (event) => {
				events.push(event);
				if (event.type === "question") {
					session.answerQuestion(event.requestId, { action: "decline" });
				} else if (event.type === "turn.end") {
					done();
				}
			},
		});
		const mode = () => {
			const config = events.findLast(({ type }) => type === "config");
			return config?.type === "config"
				? config.options.find(({ id }) => id === "mode")
				: undefined;
		};
		expect(mode()?.choices?.map(({ value }) => value)).toContain("bypass");
		await session.setConfig("mode", "bypass");
		expect(mode()?.value).toBe("bypass");
		await new Promise<void>((resolve) => {
			done = resolve;
			session.prompt("Make the greeting friendlier", []);
		});
		// Permission request was auto-approved without emitting a permission event.
		expect(events.some(({ type }) => type === "permission")).toBe(false);
		await session.setConfig("mode", "default");
		expect(mode()?.value).toBe("default");
		session.close();
	});

	it("resumes a session by the agent's id, with its options", async () => {
		const { session } = await fakeSession();
		await session.setConfig("model", "fake-small");
		const events: AgentEvent[] = [];
		const resumed = await openAcpSession({
			agent: {
				stream: connectFakeAgent({ delayScale: 0 }),
				exited: new Promise(() => {}),
			},
			cwd: "/fake",
			resume: session.id,
			log,
			emit: (event) => events.push(event),
		});
		expect(resumed.id).toBe(session.id);
		expect(events.map(({ type }) => type)).toEqual([
			"commands",
			"capabilities",
			"config",
		]);
	});

	it("reports the options of its own process, with the client bypass", async () => {
		const { session } = await fakeSession();
		expect(session.options()?.some(({ id }) => id === "mode")).toBe(true);
	});

	it("ends a failing turn with an error", async () => {
		const { events, turn } = await fakeSession();
		await turn("/fail");
		expect(events.at(-1)).toEqual({
			type: "error",
			message:
				"Internal error: The fake agent lost its connection to the model",
		});
	});

	it("answers a waiting permission request as cancelled on cancel", async () => {
		const { events, turn } = await fakeSession((event, session) => {
			if (event.type === "permission") session().cancel();
		});
		await turn("/edit");
		expect(events).toContainEqual({
			type: "permission.resolved",
			requestId: "0",
			optionId: null,
		});
		expect(events.at(-1)).toMatchObject({
			type: "turn.end",
			stopReason: "cancelled",
		});
	});
});

// Copilot CLI 1.0.116 signed out: a terminal login method, and every
// session refused with ACP's auth_required.
const signedOut = (): Stream => {
	const toAgent = new TransformStream<Uint8Array, Uint8Array>();
	const toClient = new TransformStream<Uint8Array, Uint8Array>();
	acpAgent({ name: "signed-out" })
		.onRequest("initialize", () => ({
			protocolVersion: PROTOCOL_VERSION,
			authMethods: [
				{
					type: "terminal",
					id: "copilot-login",
					name: "Log in with Copilot CLI",
					description: "Run `copilot login` in the terminal",
				},
			],
		}))
		.onRequest("session/new", () => {
			throw RequestError.authRequired();
		})
		.connect(ndJsonStream(toClient.writable, toAgent.readable));
	return ndJsonStream(toAgent.writable, toClient.readable);
};

describe("an agent that goes on by itself", () => {
	it("says what it waits on and works on, each change once", async () => {
		const { events, turn } = await fakeSession();
		await turn("/background");
		await expect
			.poll(() =>
				events.flatMap((event) =>
					event.type === "agent.working"
						? [event.working ? "works" : "rests"]
						: event.type === "agent.waiting"
							? [event.tasks.map((task) => task.description).join()]
							: [],
				),
			)
			.toEqual(["works", "Run the smoke test", "rests", "", "works", "rests"]);
	});
});

describe("claudeActivity", () => {
	it("leaves out tasks that are no activity, and other messages", () => {
		const task = (task_id: string, ambient?: boolean) => ({
			task_id,
			description: task_id,
			ambient,
		});
		expect(
			claudeActivity({
				message: {
					subtype: "background_tasks_changed",
					tasks: [task("a"), task("watch", true)],
				},
			}),
		).toEqual({
			type: "agent.waiting",
			tasks: [{ id: "a", description: "a" }],
		});
		expect(
			claudeActivity({
				message: { subtype: "session_state_changed", state: "requires_action" },
			}),
		).toEqual({ type: "agent.working", working: true });
		expect(claudeActivity({ message: { subtype: "init" } })).toBeUndefined();
	});
});

describe("steering a running turn", () => {
	it("waits for the old prompt response when steering requires a new turn", async () => {
		const oldTurn = Promise.withResolvers<{ stopReason: "end_turn" }>();
		const replied = Promise.withResolvers<void>();
		const toAgent = new TransformStream<Uint8Array, Uint8Array>();
		const toClient = new TransformStream<Uint8Array, Uint8Array>();
		let prompts = 0;
		acpAgent({ name: "steering-race" })
			.onRequest("initialize", () => ({
				protocolVersion: PROTOCOL_VERSION,
				_meta: { steering: { supported: true } },
			}))
			.onRequest("session/new", () => ({ sessionId: "race" }))
			.onRequest("session/prompt", () => {
				prompts++;
				return prompts === 1 ? oldTurn.promise : new Promise(() => {});
			})
			.onRequest(
				"_session/steering",
				(params) => params,
				() => {
					replied.resolve();
					return { outcome: "promptRequired" };
				},
			)
			.connect(ndJsonStream(toClient.writable, toAgent.readable));
		const events: AgentEvent[] = [];
		const errors: unknown[] = [];
		const queue = createPromptQueue({
			async send(one, steer) {
				if (!steer || !(await session.steer(one.text, one.attachments))) {
					session.prompt(one.text, one.attachments);
				}
			},
			changed: () => {},
			failed: (error) => errors.push(error),
		});
		const session = await openAcpSession({
			agent: {
				stream: ndJsonStream(toAgent.writable, toClient.readable),
				exited: new Promise(() => {}),
			},
			cwd: "/fake",
			log,
			emit(event) {
				events.push(event);
				if (event.type === "prompt" && !event.steered) queue.started();
				if (event.type === "turn.end") void queue.ended(true);
			},
		});
		await queue.enqueue({ id: "first", text: "first", attachments: [] });
		const steering = queue.enqueue(
			{ id: "steer", text: "steer", attachments: [] },
			true,
		);
		await replied.promise;
		await queue.enqueue({ id: "next", text: "next", attachments: [] });
		oldTurn.resolve({ stopReason: "end_turn" });
		await steering;
		expect(errors).toEqual([]);
		expect(
			events
				.filter((event) => event.type === "prompt")
				.map((event) => event.text),
		).toEqual(["first", "steer"]);
		expect(queue.messages.map(({ id }) => id)).toEqual(["next"]);
		session.close();
	});

	it("sends the message into the turn and records it as steered", async () => {
		const { events, turn } = await fakeSession((event, session) => {
			if (event.type === "permission") {
				void session()
					.steer("be brief", [])
					.then(() => session().cancel());
			}
		});
		await turn("/edit");
		expect(events.find(({ type }) => type === "capabilities")).toMatchObject({
			steering: true,
		});
		expect(events).toContainEqual({
			type: "prompt",
			text: "be brief",
			attachments: [],
			steered: true,
		});
		expect(events).toContainEqual({
			type: "message",
			text: "Steered: be brief\n\n",
		});
	});
});

describe("openAcpSession with a signed-out agent", () => {
	it("fails the start with how to sign in", async () => {
		await expect(
			openAcpSession({
				agent: { stream: signedOut(), exited: new Promise(() => {}) },
				cwd: "/fake",
				log,
				emit() {},
			}),
		).rejects.toThrow(
			"The agent needs you to sign in. Run `copilot login` in the terminal",
		);
	});
});

// Scratch agents that talk to `stream` in this process.
const scratch = (stream: () => Stream) =>
	createScratchAgents({
		launch: async () => ({ command: "agent", args: [], env: {} }),
		dir: tmpdir(),
		log,
		agentLog: log,
		start: () => ({
			stream: stream(),
			exited: new Promise(() => {}),
			stop() {},
			kill() {},
		}),
	});

describe("createOneShot", () => {
	const complete = (model: string, prompt: string) =>
		createOneShot({
			agents: scratch(() => connectFakeAgent({ delayScale: 0 })),
			permissionModes: () => ({
				option: "mode",
				values: { ask: ["default"], risky: ["auto"], allow: ["all"] },
			}),
		})({ provider: "fake", model }, prompt, []);

	it("gives the whole reply of one turn on the chosen model", async () => {
		await expect(complete("fake-small", "/reply\n\nmore")).resolves.toBe(
			"Add generated text",
		);
	});

	it("refuses what the agent asks permission for", async () => {
		// The default turn edits a file once allowed, and goes on when not.
		await expect(complete("fake-large", "edit")).resolves.not.toBe("");
	});

	it("says when the agent offers no such model", async () => {
		await expect(complete("gone", "/reply")).rejects.toThrow("no model gone");
	});

	it("fails when the turn fails", async () => {
		await expect(complete("fake-large", "/fail")).rejects.toThrow(
			"lost its connection",
		);
	});
});

describe("createAgentInspector", () => {
	const inspect = (status: ProviderStatus, stream: () => Stream) =>
		createAgentInspector({
			status: async () => status,
			login: () => "agent login",
			agents: scratch(stream),
		}).inspect("agent");
	const ready: ProviderStatus = { state: "ready", version: "1.0" };

	it("reports the models of an agent that opens a session", async () => {
		await expect(
			inspect(ready, () => connectFakeAgent({ delayScale: 0 })),
		).resolves.toMatchObject({
			state: "connected",
			version: "1.0",
			models: expect.arrayContaining([
				expect.objectContaining({ value: "fake-small" }),
			]),
		});
	});

	it("reports signed out when the agent refuses the session", async () => {
		await expect(inspect(ready, signedOut)).resolves.toMatchObject({
			state: "signed-out",
			how: expect.stringContaining("copilot login"),
		});
	});

	it("starts no agent for a provider that is not ready", async () => {
		await expect(
			inspect({ state: "missing", problem: "not found" }, () => {
				throw new Error("started");
			}),
		).resolves.toEqual({ state: "missing", problem: "not found" });
	});
});

describe("openAcpSession with a value listed twice", () => {
	// Copilot CLI 1.0.117 lists the model `auto` twice.
	const listsTwice = (): Stream => {
		const toAgent = new TransformStream<Uint8Array, Uint8Array>();
		const toClient = new TransformStream<Uint8Array, Uint8Array>();
		acpAgent({ name: "lists-twice" })
			.onRequest("initialize", () => ({ protocolVersion: PROTOCOL_VERSION }))
			.onRequest("session/new", () => ({
				sessionId: "1",
				configOptions: [
					{
						type: "select",
						id: "model",
						name: "Model",
						currentValue: "auto",
						options: [
							{ value: "auto", name: "Auto" },
							{ value: "auto", name: "Auto" },
							{
								value: "small",
								name: "Small",
								description: "Lightweight",
								_meta: { copilotUsage: "0.33x" },
							},
						],
					},
				],
			}))
			.connect(ndJsonStream(toClient.writable, toAgent.readable));
		return ndJsonStream(toAgent.writable, toClient.readable);
	};

	it("offers it once, with what the agent says about each", async () => {
		const events: AgentEvent[] = [];
		await openAcpSession({
			agent: { stream: listsTwice(), exited: new Promise(() => {}) },
			cwd: "/fake",
			log,
			emit: (event) => events.push(event),
		});
		const config = events.find(({ type }) => type === "config");
		expect(config?.type === "config" && config.options[0]?.choices).toEqual([
			{ value: "auto", label: "Auto" },
			{
				value: "small",
				label: "Small",
				description: "Lightweight",
				detail: "0.33x",
			},
		]);
	});
});

describe("promptContent", () => {
	const file = { type: "file", path: "/repo/a b.ts" } as const;
	const image = {
		type: "image",
		name: "shot.png",
		mimeType: "image/png",
		data: "AA==",
	} as const;

	it("links files and carries images, keeping no image data", () => {
		const { blocks, sent } = promptContent("look", [file, image], {
			images: true,
		});
		expect(blocks).toEqual([
			{ type: "text", text: "look" },
			{
				type: "resource_link",
				name: "a b.ts",
				uri: "file:///repo/a%20b.ts",
			},
			{ type: "image", mimeType: "image/png", data: "AA==" },
		]);
		expect(sent).toEqual([file, { type: "image", name: "shot.png" }]);
	});

	it("puts each attachment where the text marks it", () => {
		const { blocks } = promptContent(
			`see ${ATTACHMENT_MARK} and ${ATTACHMENT_MARK}`,
			[file, image],
			{ images: true },
		);
		expect(blocks.map(({ type }) => type)).toEqual([
			"text",
			"resource_link",
			"text",
			"image",
		]);
		expect(blocks[2]).toEqual({ type: "text", text: " and " });
	});

	it("sends an issue as text and keeps no description of it", () => {
		const issue = {
			type: "issue",
			key: "12",
			title: "Tiles flicker",
			description: "On zoom.",
			url: "https://example.test/12",
		} as const;
		const { blocks, sent } = promptContent("", [issue], { images: false });
		expect(blocks).toEqual([
			{
				type: "text",
				text: "Issue 12: Tiles flicker\nhttps://example.test/12\n\nOn zoom.",
			},
		]);
		expect(sent).toEqual([
			{
				type: "issue",
				key: "12",
				title: "Tiles flicker",
				url: "https://example.test/12",
			},
		]);
	});

	it("refuses an image the agent does not take, and an empty prompt", () => {
		expect(() => promptContent("", [image], { images: false })).toThrow(
			"takes no images",
		);
		expect(() => promptContent("", [], { images: true })).toThrow("empty");
	});
});

describe("startAgentOn", () => {
	const run = (script: string) =>
		startAgentOn(() => localMachine)({
			launch: { command: "/bin/sh", args: ["-c", script], env: {} },
			cwd: "/",
			log,
		});

	it("reports an exit with the last lines the agent wrote", async () => {
		const agent = run("echo no model >&2; exit 3");
		await expect(
			openAcpSession({ agent, cwd: "/", log, emit: () => {} }),
		).rejects.toThrow("The agent exited with code 3\nno model");
	});

	it("says when the agent could not start", async () => {
		const agent = startAgentOn(() => localMachine)({
			launch: { command: "/nowhere/agent", args: [], env: {} },
			cwd: "/",
			log,
		});
		await expect(agent.exited).resolves.toContain("could not start");
	});
});

describe("normalizeQuestion", () => {
	it("reads choices, text, numbers and yes or no", () => {
		const { fields, unsupported } = normalizeQuestion({
			type: "object",
			properties: {
				pick: { type: "string", oneOf: [{ const: "a", title: "A" }] },
				tags: { type: "array", items: { enum: ["x", "y"] } },
				note: { type: "string", title: "Note" },
				count: { type: "integer" },
				sure: { type: "boolean" },
			},
			required: ["pick"],
		});
		expect(unsupported).toEqual([]);
		expect(fields).toEqual([
			{
				kind: "choice",
				name: "pick",
				title: "pick",
				required: true,
				multiple: false,
				choices: [{ value: "a", label: "A" }],
				other: { name: "pick_other" },
			},
			{
				kind: "choice",
				name: "tags",
				title: "tags",
				required: false,
				multiple: true,
				choices: [
					{ value: "x", label: "x" },
					{ value: "y", label: "y" },
				],
				other: { name: "tags_other" },
			},
			{ kind: "text", name: "note", title: "Note", required: false },
			{
				kind: "number",
				name: "count",
				title: "count",
				required: false,
				integer: true,
			},
			{ kind: "boolean", name: "sure", title: "sure", required: false },
		]);
	});

	it("keeps descriptions and folds the free-text field that follows a choice into it", () => {
		const { fields } = normalizeQuestion({
			type: "object",
			properties: {
				question_0: {
					type: "string",
					title: "Library",
					description: "Which library should we use?",
					oneOf: [
						{ const: "dayjs", title: "dayjs", description: "Small" },
						{ const: "luxon", title: "luxon" },
					],
				},
				question_0_custom: {
					type: "string",
					title: "Other",
					description: "Type your own answer",
				},
				note: { type: "string", title: "Note" },
			},
		});
		expect(fields).toEqual([
			{
				kind: "choice",
				name: "question_0",
				title: "Library",
				description: "Which library should we use?",
				required: false,
				multiple: false,
				choices: [
					{ value: "dayjs", label: "dayjs", description: "Small" },
					{ value: "luxon", label: "luxon" },
				],
				other: {
					name: "question_0_custom",
					description: "Type your own answer",
				},
			},
			{ kind: "text", name: "note", title: "Note", required: false },
		]);
	});

	it("folds Antigravity's other field into its choice too", () => {
		const { fields } = normalizeQuestion({
			properties: {
				q1: { type: "string", oneOf: [{ const: "1", title: "One" }] },
				q1_other: { type: "string", title: "Other" },
			},
		});
		expect(fields).toMatchObject([{ name: "q1", other: { name: "q1_other" } }]);
	});

	it("sends words of its own as a value of their choice, in place of the pick or beside the picks", () => {
		const { fields, content } = normalizeQuestion({
			properties: {
				pick: { type: "string", enum: ["a", "b"] },
				pick_other: { type: "number" },
				tags: { type: "array", items: { enum: ["x", "y"] } },
				question_0: { type: "string", enum: ["c"] },
				question_0_custom: { type: "string" },
			},
		});
		expect(fields).toMatchObject([
			{ name: "pick", other: { name: "pick_other_" } },
			{ name: "pick_other" },
			{ name: "tags", other: { name: "tags_other" } },
			{ name: "question_0", other: { name: "question_0_custom" } },
		]);
		expect(
			content({
				pick_other_: "c",
				pick_other: 2,
				tags: ["x"],
				tags_other: "z",
				question_0_custom: "d",
			}),
		).toEqual({
			pick: "c",
			pick_other: 2,
			tags: ["x", "z"],
			question_0_custom: "d",
		});
		expect(content({ pick: "a", pick_other_: "", tags_other: "z" })).toEqual({
			pick: "a",
			tags: ["z"],
		});
	});

	it("names the properties it cannot show", () => {
		const { fields, unsupported } = normalizeQuestion({
			properties: { when: { type: "object" } },
		});
		expect(fields).toEqual([]);
		expect(unsupported).toEqual(["when"]);
	});
});

describe("workUnderWay", () => {
	const prompt: AgentEvent = { type: "prompt", text: "go", attachments: [] };
	const ended: AgentEvent = { type: "turn.end", stopReason: "end_turn" };
	const opened: AgentEvent = { type: "capabilities", images: false };

	it("sees a turn or a resume that nothing ended", () => {
		expect(workUnderWay([])).toBe(false);
		expect(workUnderWay([opened, prompt, { type: "message", text: "a" }])).toBe(
			true,
		);
		expect(workUnderWay([opened, prompt, ended])).toBe(false);
		expect(workUnderWay([prompt, { type: "interrupted" }])).toBe(false);
		expect(workUnderWay([prompt, ended, { type: "resuming" }])).toBe(true);
		expect(workUnderWay([ended, { type: "resuming" }, opened])).toBe(false);
	});

	it("sees an agent working on its own, not one that only waits", () => {
		const working: AgentEvent = { type: "agent.working", working: true };
		const waiting: AgentEvent = {
			type: "agent.waiting",
			tasks: [{ id: "a", description: "Run the tests" }],
		};
		expect(workUnderWay([prompt, ended, working])).toBe(true);
		expect(workUnderWay([prompt, ended, waiting])).toBe(false);
		expect(gone([working, waiting])).toEqual([
			{ type: "agent.working", working: false },
			{ type: "agent.waiting", tasks: [] },
		]);
		expect(gone([prompt, ended])).toEqual([]);
	});
});

describe("createAgentSessions", () => {
	// `stored` fills the store before core starts on it, and may watch it.
	const setUpSessions = (
		stored: (store: ChatStore) => ChatStore = (store) => store,
	) => {
		const db = openDatabase(":memory:");
		migrate(db, migrations);
		db.exec(`INSERT INTO projects VALUES ('p', '/r', 'r', 'main', 0, NULL);
			INSERT INTO worktrees VALUES ('w', 'p', 'feature', '/r', 0, 0, NULL, 'ask', NULL, NULL);`);
		const store = stored(createChatStore(db));
		const coreEvents: StateEvent[] = [];
		const sessionEvents: SessionEvent[] = [];
		const activated: { worktree: string; sessionId: string }[] = [];
		const sessions = createAgentSessions({
			context: () => ({
				tools: false,
				off: Promise.resolve({ mcpServers: [], skills: [] }),
				loaded: Promise.resolve(undefined),
			}),
			launch: async () => ({ command: "fake", args: [], env: {} }),
			openTools: () => {
				throw new Error("no tools");
			},
			permissionModes: () => undefined,
			worktree: () => ({
				path: "/r",
				index: 0,
			}),
			defaultPermissionMode: () => "ask",
			savePermissionMode: () => {},
			store,
			record: (event) => coreEvents.push(event),
			unread: () => false,
			worked: () => {},
			log,
			agentLog: log,
			emit: (event) => sessionEvents.push(event),
			activated: (worktree, sessionId) =>
				activated.push({ worktree, sessionId }),
			start: () => ({
				stream: connectFakeAgent({ delayScale: 0 }),
				exited: new Promise(() => {}),
				stop() {},
				kill() {},
			}),
		});
		return { db, store, coreEvents, sessionEvents, activated, sessions };
	};

	it("leaves the history of a chat put away at start unread as worktrees change", () => {
		const read: string[] = [];
		const { sessions } = setUpSessions((store) => {
			store.add({
				id: "c",
				worktree: "w",
				provider: "fake",
				agentSession: "s",
			});
			store.append("c", { type: "message", text: "Done", at: 1 });
			return {
				...store,
				events(chat) {
					read.push(chat);
					return store.events(chat);
				},
			};
		});
		const out = { listed: new Set(["w"]), inUse: new Set<string>() };
		sessions.keep(out);
		sessions.keep(out);
		expect(read).toEqual([]);
	});

	it("configures model and effort on start and exposes sessionInfo", async () => {
		const { sessions, store, sessionEvents } = setUpSessions();
		const small = await sessions.start("w", "fake", { model: "fake-small" });
		expect(sessions.sessionInfo(small)).toMatchObject({
			provider: "fake",
			model: "fake-small",
			modelLabel: "Fake Small",
			promptCount: 0,
		});
		expect(sessions.sessionInfo(small)?.effort).toBeUndefined();
		expect(store.events(small).length).toBeGreaterThan(0);
		expect(sessionEvents.some((event) => event.sessionId === small)).toBe(true);

		const large = await sessions.start("w", "fake", {
			model: "fake-large",
			effort: "high",
			effortExplicit: true,
		});
		expect(sessions.sessionInfo(large)).toMatchObject({
			provider: "fake",
			model: "fake-large",
			modelLabel: "Fake Large",
			effort: "high",
		});
	});

	it("rejects unsupported explicit effort cleanly without persisting or emitting events", async () => {
		const { sessions, store, sessionEvents, activated } = setUpSessions();
		await expect(
			sessions.start("w", "fake", {
				model: "fake-small",
				effort: "high",
				effortExplicit: true,
			}),
		).rejects.toThrow("does not offer thinking effort");
		expect(store.all()).toEqual([]);
		expect(sessionEvents).toEqual([]);
		expect(activated).toEqual([]);

		// Inherited non-explicit effort skips cleanly when switching to fake-small.
		const inherited = await sessions.start("w", "fake", {
			model: "fake-small",
			effort: "high",
			effortExplicit: false,
		});
		expect(sessions.sessionInfo(inherited)?.model).toBe("fake-small");
	});

	it("records an active error chat via recordStartError", () => {
		const { sessions, store, coreEvents, sessionEvents, activated } =
			setUpSessions();
		const chatId = sessions.recordStartError(
			"w",
			"fake",
			"Agent exited unexpectedly",
		);
		expect(activated).toEqual([{ worktree: "w", sessionId: chatId }]);
		expect(store.events(chatId)).toMatchObject([
			{ type: "error", message: "Agent exited unexpectedly" },
		]);
		expect(sessionEvents).toMatchObject([
			{
				sessionId: chatId,
				event: { type: "error", message: "Agent exited unexpectedly" },
			},
		]);
		expect(coreEvents).toEqual([
			{
				type: "chat.turn.failed",
				worktree: "w",
				chat: chatId,
				reason: "Agent exited unexpectedly",
			},
		]);
	});
});
