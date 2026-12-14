import type { SearchResult } from "@yaa/contracts/kb";
import {
	factToken,
	formatSearch,
	passageToken,
	searchRecall,
} from "@yaa/core/kb";
import { describe, expect, it } from "vitest";

const fact = {
	id: 4,
	space: "work",
	title: "Deploy from main",
	body: "Never deploy by hand.",
	tags: [],
	reviewAt: null,
	appliesTo: { projects: [], paths: [], keywords: [] },
	status: "active" as const,
	author: "user",
	createdAt: 1,
	updatedAt: 1,
};

const result: SearchResult = {
	facts: [],
	passages: [
		{
			chunk: 1,
			document: {
				id: 12,
				title: "Handbook",
				kind: "pdf",
				space: "work",
				date: null,
				sourceUri: null,
			},
			headingPath: ["Releases"],
			pageFrom: 3,
			pageTo: 4,
			snippet: { text: "Tag on main.", marks: [] },
			before: null,
			after: null,
			score: 1,
			relevance: null,
			ranks: { keyword: 1, vector: null },
		},
	],
	semantic: false,
	reranked: false,
	tookMs: 1,
};

describe("knowledge base recall", () => {
	it("gives each passage and fact a token to cite it by", () => {
		expect(passageToken(12, null, null)).toBe("[kb:12]");
		expect(passageToken(12, 3, 3)).toBe("[kb:12 p.3]");
		expect(passageToken(12, 3, 4)).toBe("[kb:12 p.3-4]");
		expect(factToken(4)).toBe("[fact:4]");
		const text = formatSearch(result, [fact]);
		expect(text).toContain("- [fact:4] Deploy from main");
		expect(text).toContain("- [kb:12 p.3-4] Handbook › Releases");
	});

	it("makes recall cards of what a search found, and none of nothing", () => {
		const recall = searchRecall("deploy", result, [fact], () => "Work");
		expect(recall?.items.map((item) => [item.kind, item.token])).toEqual([
			["fact", "[fact:4]"],
			["passage", "[kb:12 p.3-4]"],
		]);
		expect(
			searchRecall("deploy", { ...result, passages: [] }, [], () => "Work"),
		).toBeNull();
	});
});
