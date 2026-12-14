import type { AgentEvent } from "@yaa/contracts/agent-events";
import { describe, expect, it } from "vitest";
import {
	appendEvents,
	citedParts,
	EMPTY_TRANSCRIPT,
	recallBody,
	recallLink,
	recallSearchLink,
	recallSummary,
	recallText,
	recallWhere,
} from "../transcript.ts";

const passage = {
	kind: "passage" as const,
	token: "[kb:12 p.3]",
	document: 12,
	title: "Handbook",
	documentKind: "pdf" as const,
	space: "space:1",
	spaceName: "Company",
	headingPath: ["Releases"],
	pageFrom: 3,
	pageTo: 3,
	text: "Deploy from main.",
	sourceUri: null,
};
const fact = {
	kind: "fact" as const,
	token: "[fact:4]",
	fact: 4,
	title: "Deploy rule",
	body: "Never deploy by hand.",
	space: "space:1",
	spaceName: "Company",
};
const recall = (items: (typeof passage | typeof fact)[]): AgentEvent => ({
	type: "kbRecall",
	tool: "kb_search",
	query: "deploy",
	items,
});

describe("knowledge base recall in the chat", () => {
	it("numbers each recalled item once, in the order the chat recalled it", () => {
		const transcript = appendEvents(EMPTY_TRANSCRIPT, [
			recall([passage]),
			recall([fact, passage]),
		]);
		expect(transcript.items.map((item) => item.kind)).toEqual([
			"recall",
			"recall",
		]);
		expect(transcript.citations["[kb:12 p.3]"]?.number).toBe(1);
		expect(transcript.citations["[fact:4]"]?.number).toBe(2);
	});

	it("turns recalled tokens into citations and leaves others as text", () => {
		const { citations } = appendEvents(EMPTY_TRANSCRIPT, [recall([passage])]);
		expect(citedParts("Use main [kb:12 p.3], not [kb:99].", citations)).toEqual(
			[
				{ text: "Use main " },
				{ citation: { number: 1, item: passage } },
				{ text: ", not [kb:99]." },
			],
		);
		expect(citedParts("plain", citations)).toEqual([{ text: "plain" }]);
	});

	it("links a passage to its document's page and a fact to its space's facts", () => {
		expect(recallLink(passage, false)).toBe(
			"section/knowledge/document/12/page/3",
		);
		expect(recallLink(passage, true)).toBe(
			"section/knowledge/document/12/original",
		);
		expect(recallLink(fact, false)).toBe(
			"section/knowledge/space/space%3A1/facts/4",
		);
		expect(recallText(fact)).toBe(
			"Deploy rule: Never deploy by hand. [fact:4]",
		);
	});

	it("says where an item is from and what a card holds", () => {
		expect(recallWhere(passage)).toBe("Company · page 3 · Releases");
		expect(
			recallWhere({ ...passage, headingPath: ["Handbook"], pageFrom: null }),
		).toBe("Company");
		expect(recallWhere(fact)).toBe("fact · Company");
		expect(
			recallSummary([fact, passage, { ...passage, spaceName: "Work" }]),
		).toBe("1 fact · 2 passages from Company, Work");
		expect(
			recallBody({ ...fact, body: "Tag `v*`; needs **two** approvals." }),
		).toBe("Tag v*; needs two approvals.");
		expect(recallSearchLink("deploy rules")).toBe(
			"section/knowledge/search/deploy%20rules",
		);
	});
});
