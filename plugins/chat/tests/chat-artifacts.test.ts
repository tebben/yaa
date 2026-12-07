import type { AgentEvent } from "@yaa/contracts/agent-events";
import { toolWrites, writtenOutside } from "@yaa/contracts/artifacts";
import { describe, expect, it } from "vitest";
import {
	appendEvents,
	chatArtifacts,
	EMPTY_TRANSCRIPT,
} from "../transcript.ts";

const root = "/work/repo";
const write = (toolCallId: string, path: string): AgentEvent[] => [
	{
		type: "tool.start",
		toolCallId,
		title: `Write ${path}`,
		kind: "edit",
		status: "pending",
		output: [{ type: "diff", path, newText: "<p>" }],
	},
	{ type: "tool.end", toolCallId, status: "completed" },
];
const events: AgentEvent[] = [
	...write("1", "/tmp/report.html"),
	...write("2", "/tmp/chart.png"),
	...write("3", `${root}/src/a.ts`),
	{
		type: "artifact",
		id: "c",
		version: 1,
		title: "Chart",
		folder: "0".repeat(24),
		file: "chart.png",
		source: "/tmp/chart.png",
	},
];

describe("chatArtifacts", () => {
	it("lists the published artifacts and the files left outside the worktree", () => {
		const { artifacts, outside } = chatArtifacts(
			appendEvents(EMPTY_TRANSCRIPT, events).items,
			root,
		);
		expect(artifacts.map(({ title }) => title)).toEqual(["Chart"]);
		expect(outside).toEqual(["/tmp/report.html"]);
	});

	// Core refuses to keep a file the shelf did not offer.
	it("offers what core lets the user keep", () => {
		const published = new Set(["/tmp/chart.png"]);
		expect(
			chatArtifacts(appendEvents(EMPTY_TRANSCRIPT, events).items, root).outside,
		).toEqual(writtenOutside(toolWrites(events), published, root));
	});
});
