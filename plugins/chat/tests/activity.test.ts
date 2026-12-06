import { describe, expect, it } from "vitest";
import {
	type Block,
	blocks,
	duration,
	formatDuration,
	splitCommand,
	summarize,
	type TranscriptItem,
	thoughtHeadline,
	toolFace,
	toolState,
} from "../transcript.ts";

type Tool = Extract<TranscriptItem, { kind: "tool" }>;

const tool = (key: number, extra: Partial<Tool> = {}): Tool => ({
	key,
	at: undefined,
	until: undefined,
	kind: "tool",
	toolCallId: String(key),
	title: "Do it",
	tool: "other",
	name: undefined,
	input: {},
	status: "completed",
	locations: [],
	output: [],
	...extra,
});
const thought = (key: number): TranscriptItem => ({
	key,
	at: undefined,
	until: undefined,
	kind: "thinking",
	text: "Hmm",
});
const message = (key: number): TranscriptItem => ({
	key,
	at: undefined,
	until: undefined,
	kind: "message",
	text: "Done",
});

const kinds = (list: Block[]) =>
	list.map((block) =>
		block.kind === "activity"
			? `activity ${block.items.length}`
			: block.item.kind,
	);

describe("blocks", () => {
	it("groups a run of thinking and tool calls", () => {
		const list = blocks([thought(0), tool(1), message(2), tool(3)]);
		expect(kinds(list)).toEqual(["activity 2", "message", "activity 1"]);
	});

	it("keeps a change to a file on its own", () => {
		const edit = tool(2, {
			tool: "edit",
			output: [{ type: "diff", path: "a.ts", newText: "x" }],
		});
		expect(kinds(blocks([tool(0), tool(1), edit, tool(3)]))).toEqual([
			"activity 2",
			"tool",
			"activity 1",
		]);
	});
});

describe("toolFace", () => {
	it("knows a skill by its argument", () => {
		expect(toolFace(tool(0, { input: { skill: "diagnosing-bugs" } }))).toEqual({
			type: "skill",
			name: "diagnosing-bugs",
		});
	});

	it("splits an MCP tool's name", () => {
		expect(toolFace(tool(0, { name: "mcp__github__list_issues" }))).toEqual({
			type: "mcp",
			server: "github",
			tool: "list_issues",
		});
	});

	it("takes a pattern for a search, whatever kind the agent calls it", () => {
		expect(
			toolFace(tool(0, { tool: "read", input: { pattern: "marker" } })),
		).toEqual({
			type: "search",
			query: "marker",
		});
		expect(toolFace(tool(0, { tool: "search" }))).toEqual({
			type: "search",
			query: undefined,
		});
	});

	it("shows the command, or the title when the agent gives none", () => {
		expect(
			toolFace(tool(0, { tool: "execute", input: { command: "ls" } })),
		).toEqual({
			type: "execute",
			command: "ls",
		});
		expect(toolFace(tool(0, { tool: "execute", title: "ls -la" }))).toEqual({
			type: "execute",
			command: "ls -la",
		});
	});
});

describe("summarize", () => {
	it("counts what a group did", () => {
		const items = blocks([
			thought(0),
			tool(1, { tool: "search" }),
			tool(2, { tool: "search" }),
			tool(3, { tool: "read" }),
			tool(4, { tool: "execute" }),
		])[0];
		expect(items?.kind === "activity" && summarize(items.items)).toBe(
			"thought · 2 searches · 1 file · 1 command",
		);
	});
});

describe("duration", () => {
	it("runs from the first start to the last event", () => {
		const items = [
			{ ...thought(0), at: 1000, until: 7000 },
			{ ...tool(1), at: 7000, until: 49_000 },
		];
		expect(duration(items)).toBe(48_000);
		expect(duration([thought(0)])).toBeUndefined();
	});

	it("is written short, and not at all under a second", () => {
		expect(formatDuration(48_000)).toBe("48s");
		expect(formatDuration(72_400)).toBe("1m 12s");
		expect(formatDuration(400)).toBeUndefined();
	});
});

describe("thoughtHeadline", () => {
	it("is the first line, without emphasis marks", () => {
		expect(thoughtHeadline("\n**Planning the change**\nMore")).toBe(
			"Planning the change",
		);
	});
});

describe("toolState", () => {
	it("runs while its group is live and the call is open", () => {
		expect(toolState(tool(0, { status: "in_progress" }), true).running).toBe(
			true,
		);
		expect(toolState(tool(0, { status: "in_progress" }), false).running).toBe(
			false,
		);
		expect(toolState(tool(0, { status: "completed" }), true).running).toBe(
			false,
		);
	});

	it("says how long a finished call took, and notes a failure or a stop", () => {
		const done = tool(0, { at: 1000, until: 13_000 });
		expect(toolState(done, false)).toMatchObject({ took: "12s", note: "" });
		expect(toolState(tool(0, { status: "failed" }), false).note).toBe("failed");
		expect(toolState(tool(0, { status: "stopped" }), false).note).toBe(
			"stopped",
		);
	});
});

describe("splitCommand", () => {
	it("splits an executable from normalized trailing arguments", () => {
		expect(splitCommand("pnpm   test")).toEqual({
			head: "pnpm",
			args: "test",
		});
		expect(splitCommand("  ls\n-la   src  ")).toEqual({
			head: "ls",
			args: "-la src",
		});
		expect(splitCommand("pwd")).toEqual({ head: "pwd", args: "" });
	});
});
