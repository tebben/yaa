import {
	appliesText,
	bySpace,
	byteSize,
	engineOptions,
	factFields,
	factFromFields,
	homePath,
	languageName,
	lastPart,
	NO_SELECTION,
	pageLabel,
	parseDay,
	parseTags,
	plainMarked,
	segments,
	selectionFilter,
	shortDate,
	stageName,
	tableCells,
	toggled,
} from "@yaa/plugin-knowledge/format";
import { describe, expect, it } from "vitest";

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

describe("engineOptions", () => {
	it("names what the default stands for, and offers each downloaded model", () => {
		const model = {
			id: "lighton",
			name: "LightOnOCR-2-1B",
			purpose: "ocr" as const,
			bytes: 1,
			received: 0,
			error: null,
		};
		expect(
			engineOptions([{ ...model, state: "ready" }], "ocr").map((o) => o.label),
		).toEqual(["Default: LightOnOCR-2-1B", "Off", "LightOnOCR-2-1B"]);
		expect(
			engineOptions([{ ...model, state: "absent" }], "text").map(
				(o) => o.label,
			),
		).toEqual(["Default: none downloaded", "Off: rules only"]);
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
		expect(toggled(toggled(["a"], "b"), "a")).toEqual(["b"]);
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
