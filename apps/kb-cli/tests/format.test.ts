import { formatSearch, formatSpaces } from "@yaa/kb-cli/format";
import { describe, expect, it } from "vitest";

const settings = {
	ocr: "default",
	summary: "default",
	vocabulary: [],
	expiryDays: null,
	suggestTags: false,
};

describe("formatSpaces", () => {
	it("pads the columns and says who reads each space", () => {
		const text = formatSpaces([
			{
				id: "personal",
				kind: "user",
				name: "Personal",
				icon: "user",
				privacy: "local",
				documents: 3,
				facts: 0,
				passages: 9,
				processing: 0,
				failed: 0,
				settings,
			},
			{
				id: "work",
				kind: "user",
				name: "Work",
				icon: "briefcase",
				privacy: "agents",
				documents: 12,
				facts: 2,
				passages: 40,
				processing: 1,
				failed: 0,
				settings,
			},
		]);
		expect(text.split("\n")).toEqual([
			"SPACE     DOCUMENTS  FACTS  READ BY         NAME",
			"personal  3          0      you only        Personal",
			"work      12         2      you and agents  Work",
		]);
	});
});

describe("formatSearch", () => {
	it("says when nothing was found", () => {
		expect(
			formatSearch({
				facts: [],
				passages: [],
				semantic: false,
				reranked: false,
				tookMs: 3,
			}),
		).toBe("Nothing found.");
	});

	it("cites each passage by document, page and section", () => {
		const text = formatSearch({
			facts: [],
			passages: [
				{
					chunk: 1,
					document: {
						id: 7,
						title: "Deploys",
						kind: "pdf",
						space: "work",
						date: null,
						sourceUri: null,
					},
					headingPath: ["Cloud"],
					pageFrom: 2,
					pageTo: 3,
					snippet: { text: "Deploy on Tuesdays.", marks: [] },
					before: null,
					after: null,
					score: 1,
					relevance: null,
					ranks: { keyword: 1, vector: null },
				},
			],
			semantic: false,
			reranked: false,
			tookMs: 4.2,
		});
		expect(text).toContain(
			"document 7, pp. 2-3 · work\n  Deploys › Cloud\n    Deploy on Tuesdays.",
		);
		expect(text).toContain("0 facts, 1 passages, by keywords;");
	});
});
