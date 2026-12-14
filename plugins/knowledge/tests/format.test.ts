import type { Passage } from "@yaa/contracts/kb";
import {
	appliesText,
	bySpace,
	byteSize,
	engineOptions,
	expiryDays,
	expiryValue,
	factFields,
	factFromFields,
	filterText,
	homePath,
	knowledgeLink,
	languageName,
	lastPart,
	leftText,
	NO_SELECTION,
	originName,
	type Place,
	pageAt,
	pageLabel,
	parseDay,
	parseTags,
	placePath,
	plainMarked,
	rangeBetween,
	scoreText,
	segments,
	selectionFilter,
	shortDate,
	shortTime,
	sourceNote,
	stageName,
	stageStep,
	startFilter,
	tableCells,
	toggled,
} from "@yaa/plugin-knowledge/format";
import { describe, expect, it } from "vitest";

const passageBase: Passage = {
	chunk: 1,
	document: {
		id: 1,
		title: "Deploy rules",
		kind: "text",
		space: "work",
		date: null,
		sourceUri: null,
	},
	headingPath: [],
	pageFrom: null,
	pageTo: null,
	snippet: { text: "", marks: [] },
	before: null,
	after: null,
	score: 0,
	relevance: null,
	ranks: { keyword: null, vector: null },
};

describe("segments", () => {
	it("splits a text at its marks", () => {
		expect(
			segments({
				text: "a deploy to production",
				marks: [
					[2, 8],
					[12, 22],
				],
			}),
		).toEqual([
			{ text: "a ", marked: false },
			{ text: "deploy", marked: true },
			{ text: " to ", marked: false },
			{ text: "production", marked: true },
		]);
	});
});

describe("dates and labels", () => {
	it("shows the day this year and the month before", () => {
		const now = Date.UTC(2026, 11, 12);
		expect(shortDate(Date.UTC(2026, 11, 1, 12), now)).toBe("Dec 1");
		expect(shortDate(Date.UTC(2025, 8, 3, 12), now)).toBe("Sep 2025");
		expect(shortDate(null, now)).toBe("");
	});

	it("names a page or a range", () => {
		expect(pageLabel(4, 4)).toBe("Page 4");
		expect(pageLabel(4, 6)).toBe("Pages 4–6");
		expect(pageLabel(null, null)).toBe("");
	});

	it("reads a day, none, or nothing valid", () => {
		expect(parseDay("2026-03-01")).toBe(Date.UTC(2026, 2, 1));
		expect(parseDay(" ")).toBeNull();
		expect(parseDay("March")).toBeUndefined();
	});

	it("reads tags typed on one line", () => {
		expect(parseTags("#infra, hr infra")).toEqual(["infra", "hr"]);
	});
});

describe("facts", () => {
	const fields = {
		...factFields(undefined, "work"),
		title: " Deploys ",
		body: "Never by hand.",
	};

	it("says a fact with no targets applies to its whole space", () => {
		const name = (id: string) => `project ${id}`;
		expect(appliesText({ projects: [], paths: [], keywords: [] }, name)).toBe(
			"all chats in its space",
		);
		expect(
			appliesText(
				{ projects: ["a"], paths: ["infra/**"], keywords: ["deploy"] },
				name,
			),
		).toBe("project a, infra/**, deploy");
	});

	it("turns the editor's fields into a fact", () => {
		expect(
			factFromFields({
				...fields,
				paths: "infra/**, ",
				keywords: "deploy,release",
				reviewAt: "2027-03-01",
			}),
		).toEqual({
			fact: {
				space: "work",
				title: "Deploys",
				body: "Never by hand.",
				tags: [],
				appliesTo: {
					projects: [],
					paths: ["infra/**"],
					keywords: ["deploy", "release"],
				},
				reviewAt: Date.UTC(2027, 2, 1),
			},
		});
	});

	it("refuses a fact without a title or with a bad date", () => {
		expect(factFromFields({ ...fields, title: "  " })).toEqual({
			problem: "A fact needs a title.",
		});
		expect(factFromFields({ ...fields, reviewAt: "March" })).toEqual({
			problem: "Write the review date as yyyy-mm-dd.",
		});
	});

	it("groups facts by space in the spaces' order, leaving out empty ones", () => {
		const fact = (id: number, space: string) => ({
			...fields,
			id,
			space,
			tags: [],
			appliesTo: { projects: [], paths: [], keywords: [] },
			reviewAt: null,
			status: "active" as const,
			author: "user",
			createdAt: 0,
			updatedAt: 0,
		});
		const groups = bySpace(
			[fact(1, "work"), fact(2, "personal")],
			["personal", "work", "project:a"],
		);
		expect(
			groups.map((group) => [group.space, group.facts.map((f) => f.id)]),
		).toEqual([
			["personal", [2]],
			["work", [1]],
		]);
	});
});

describe("paths", () => {
	it("writes the home folder as ~ and finds a path's own name", () => {
		expect(homePath("/home/teebs/Documents/work")).toBe("~/Documents/work");
		expect(homePath("C:\\Users\\teebs\\Docs")).toBe("~\\Docs");
		expect(lastPart("/home/teebs/Documents/work/")).toBe("work");
		expect(lastPart("notes.md")).toBe("notes.md");
	});

	it("names an issue or change request by its number", () => {
		const url = "https://github.com/acme/api/issues/12";
		expect(originName({ kind: "issue", sourceUri: url })).toBe("Issue 12");
		expect(originName({ kind: "pdf", sourceUri: "/a/b.pdf" })).toBe("b.pdf");
		expect(originName({ kind: "text", sourceUri: null })).toBe("pasted");
	});
});

describe("plainMarked", () => {
	it("drops bold and code marks and keeps the matches on their words", () => {
		const text = "Tag `v*`; needs **two approvals** for production";
		const from = text.indexOf("production");
		expect(plainMarked({ text, marks: [[from, from + 10]] })).toEqual({
			text: "Tag v*; needs two approvals for production",
			marks: [[32, 42]],
		});
	});
});

describe("tableCells", () => {
	it("splits a table block into rows and cells", () => {
		expect(tableCells("Region | Who\neu-west-1 | the pipeline")).toEqual([
			["Region", "Who"],
			["eu-west-1", "the pipeline"],
		]);
	});
});

const ENGINES = [
	{ id: "tess", title: "Tesseract", local: true },
	{ id: "cloud", title: "Cloud OCR", local: false },
];

describe("engineOptions", () => {
	it("names what the default stands for, offers the agent and each downloaded model", () => {
		const model = {
			id: "lighton",
			name: "LightOnOCR-2-1B",
			purpose: "ocr" as const,
			bytes: 1,
			received: 0,
			error: null,
		};
		expect(
			engineOptions([{ ...model, state: "ready" }], "ocr", true, []).map(
				(o) => o.label,
			),
		).toEqual([
			"Default: LightOnOCR-2-1B",
			"Off",
			"Your agent",
			"LightOnOCR-2-1B",
		]);
		expect(
			engineOptions(
				[{ ...model, state: "absent" }],
				"text",
				false,
				ENGINES,
			).map((o) => o.label),
		).toEqual([
			"Default: none downloaded",
			"Off: rules only",
			"Your agent: not while local only",
		]);
	});
});

describe("engineOptions with plugins' OCR engines", () => {
	it("offers them for scans, and says when one may not read a local-only space", () => {
		expect(
			engineOptions([], "ocr", false, ENGINES).map((o) => o.label),
		).toEqual([
			"Default: none downloaded",
			"Off",
			"Your agent: not while local only",
			"Tesseract",
			"Cloud OCR: not while local only",
		]);
	});
});

describe("selectionFilter", () => {
	it("sends only what narrows, and turns a date preset into a bound", () => {
		expect(selectionFilter(NO_SELECTION, 0)).toEqual({});
		const now = Date.UTC(2026, 11, 13);
		expect(
			selectionFilter(
				{ ...NO_SELECTION, tags: ["deploy"], since: "month" },
				now,
			),
		).toEqual({ tags: ["deploy"], from: now - 30 * 24 * 60 * 60 * 1000 });
		expect(selectionFilter({ ...NO_SELECTION, sources: [3] }, now)).toEqual({
			sources: [3],
		});
		expect(toggled(toggled(["a"], "b"), "a")).toEqual(["b"]);
	});
});

describe("pageAt", () => {
	it("takes the last page mark above the reading line, or the first page", () => {
		const marks = [
			{ page: 1, top: -900 },
			{ page: 2, top: 30 },
			{ page: 3, top: 400 },
		];
		expect(pageAt(marks, 48)).toBe(2);
		expect(pageAt(marks, 10)).toBe(1);
		expect(pageAt([{ page: 4, top: 200 }], 48)).toBe(4);
		expect(pageAt([], 48)).toBe(1);
	});
});

describe("scoreText and expiry", () => {
	it("says where a passage ranked, and reads the expiry choice", () => {
		const passage = {
			score: 0.0325,
			relevance: 0.91,
			ranks: { keyword: 3, vector: null },
		};
		expect(scoreText({ ...passageBase, ...passage })).toBe(
			"keyword #3 · vector – · fused 0.0325 · rerank 0.91",
		);
		expect(expiryDays(expiryValue(30))).toBe(30);
		expect(expiryDays(expiryValue(null))).toBeNull();
	});
});

describe("languageName", () => {
	it("names a language by its code", () => {
		expect(languageName("nl")).toBe("Dutch");
		expect(languageName("fr")).toBe("French");
	});
});

describe("stageName", () => {
	it("writes OCR in capitals and other stages with a capital", () => {
		expect(stageName("ocr")).toBe("OCR");
		expect(stageName("embed")).toBe("Embed");
	});
});

describe("byteSize", () => {
	it("goes up to gigabytes", () => {
		expect(byteSize(2048)).toBe("2 KB");
		expect(byteSize(1_458_756_704)).toBe("1.36 GB");
	});
});

describe("rangeBetween", () => {
	it("ticks the rows from the last ticked one to the pressed one, either way", () => {
		const order = [5, 4, 3, 2, 1];
		expect(rangeBetween(order, 4, 2)).toEqual([4, 3, 2]);
		expect(rangeBetween(order, 2, 4)).toEqual([4, 3, 2]);
		expect(rangeBetween(order, 9, 3)).toEqual([3]);
		expect(rangeBetween(order, 4, 9)).toEqual([]);
	});
});

describe("source filters", () => {
	it("starts a pull request source on open and merged ones of the last 90 days", () => {
		const filter = startFilter("requests");
		expect(filter).toMatchObject({ states: ["open", "merged"], sinceDays: 90 });
		expect(filterText(filter, "requests")).toBe(
			"open and merged · last 90 days · with comments",
		);
		expect(filterText(filter, "folder")).toBe("everything");
	});
});

describe("activity", () => {
	it("places a stage in the pipeline and says how long is left", () => {
		expect(stageStep("extract")).toBe(0);
		expect(stageStep("embed")).toBe(4);
		expect(leftText(null)).toBe("");
		expect(leftText(20_000)).toBe("less than a minute left");
		expect(leftText(5 * 60_000)).toBe("about 5 min left");
		expect(leftText(90 * 60_000)).toBe("about 1.5 h left");
	});
});

describe("knowledgeLink", () => {
	it("reads a link to a document, its original, a space, the facts or a search", () => {
		expect(knowledgeLink("document/12")).toEqual({
			kind: "place",
			place: { kind: "document", document: 12 },
		});
		expect(knowledgeLink("document/12/original")).toEqual({
			kind: "original",
			document: 12,
		});
		expect(knowledgeLink("space/space%3A1")).toEqual({
			kind: "place",
			place: { kind: "space", space: "space:1", tab: "overview" },
		});
		expect(knowledgeLink("facts")).toEqual({
			kind: "place",
			place: { kind: "facts" },
		});
		expect(knowledgeLink("search/deploy%20rules")).toEqual({
			kind: "query",
			query: "deploy rules",
		});
		expect(knowledgeLink("document/x")).toBeUndefined();
		expect(knowledgeLink("space/a/nowhere")).toBeUndefined();
		expect(knowledgeLink("run/1")).toBeUndefined();
	});

	it("reads back the path of every place the section shows", () => {
		const places: Place[] = [
			{ kind: "search" },
			{ kind: "facts" },
			{ kind: "inbox" },
			{ kind: "activity" },
			{ kind: "models" },
			{ kind: "space", space: "project:a/b", tab: "documents" },
			{ kind: "space", space: "work", tab: "settings" },
			{ kind: "document", document: 7 },
		];
		for (const place of places) {
			expect(knowledgeLink(placePath(place))).toEqual({ kind: "place", place });
		}
	});
});

describe("shortTime", () => {
	it("shows a time today as hours and minutes, else the day", () => {
		const now = new Date(2026, 11, 14, 12, 0).getTime();
		expect(shortTime(new Date(2026, 11, 14, 9, 5).getTime(), now)).toBe(
			"09:05",
		);
		expect(shortTime(new Date(2026, 11, 13, 9, 5).getTime(), now)).toBe(
			"Dec 13",
		);
	});
});

describe("sourceNote", () => {
	it("says when a source last read, or that it has not", () => {
		const now = new Date(2026, 11, 14, 12, 0).getTime();
		expect(
			sourceNote({ syncedAt: new Date(2026, 11, 14, 10, 42).getTime() }, now),
		).toBe("last read 10:42");
		expect(sourceNote({ syncedAt: null }, now)).toBe("not read yet");
	});
});
