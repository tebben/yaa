import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import { createIssueDrafts } from "../agent-tools.ts";

const tracker = {
	name: "GitHub",
	repo: "acme/app",
	visibility: "public",
} as const;

const draft = (title: string, replaces?: string) => ({
	title,
	body: "## Problem\n\nIt breaks.",
	labels: ["bug"],
	assignee: null,
	fields: {},
	tracker,
	...(replaces === undefined ? {} : { replaces }),
});

const chat = () => {
	const events: AgentEvent[] = [];
	const prompts: string[] = [];
	const drafts = createIssueDrafts({
		events: () => events,
		add: (_id, event) => events.push(event),
		prompt: (_id, text) => prompts.push(text),
	});
	return { events, prompts, drafts };
};

describe("issue drafts", () => {
	it("numbers each draft after the chat's drafts so far", () => {
		const { drafts } = chat();
		expect(drafts.show("c", draft("One")).id).toBe("1");
		expect(drafts.show("c", draft("Two")).id).toBe("2");
	});

	it("resolves the draft another replaces before showing that one", () => {
		const { events, drafts } = chat();
		drafts.show("c", draft("One"));
		drafts.show("c", draft("One, shorter", "1"));
		expect(events.slice(1).map((event) => event.type)).toEqual([
			"issueDraft.resolved",
			"issueDraft",
		]);
		expect(events[1]).toEqual({
			type: "issueDraft.resolved",
			id: "1",
			outcome: { kind: "replaced", by: "2" },
		});
		expect(() => drafts.show("c", draft("Again", "1"))).toThrow(/not open/);
	});

	it("tells the agent what the user decided, once", () => {
		const { events, prompts, drafts } = chat();
		drafts.show("c", draft("One"));
		drafts.show("c", draft("Two"));
		drafts.decide("c", "1", {
			kind: "created",
			key: "233",
			url: "https://github.com/acme/app/issues/233",
			title: "One",
		});
		drafts.decide("c", "2", { kind: "discarded" });
		expect(prompts).toEqual([
			"Issue draft 1 created as #233 (https://github.com/acme/app/issues/233)",
			"Issue draft 2 discarded",
		]);
		expect(events.at(-1)).toEqual({
			type: "issueDraft.resolved",
			id: "2",
			outcome: { kind: "discarded" },
		});
		expect(() => drafts.decide("c", "2", { kind: "discarded" })).toThrow(
			/decided already/,
		);
	});
});
