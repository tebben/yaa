import { describe, expect, it } from "vitest";
import {
	age,
	codeLanguage,
	documentName,
	kindColumn,
	kindLabel,
	pageCount,
	processingSteps,
	rangeText,
	scanText,
	seekTerms,
} from "../table.ts";

describe("table", () => {
	it("says how long ago a document was added", () => {
		const now = 10 * 365 * 24 * 3_600_000;
		const ago = (ms: number) => age(now - ms, now);
		expect(ago(10_000)).toBe("now");
		expect(ago(5 * 60_000)).toBe("5m");
		expect(ago(2 * 3_600_000)).toBe("2h");
		expect(ago(3 * 24 * 3_600_000)).toBe("3d");
		expect(ago(8 * 24 * 3_600_000)).toBe("1w");
		expect(ago(70 * 24 * 3_600_000)).toBe("2mo");
		expect(ago(800 * 24 * 3_600_000)).toBe("2y");
	});

	it("names a document by its file, and its kind by extension where text says too little", () => {
		expect(documentName({ fileName: "a.pdf", title: "A" })).toBe("a.pdf");
		expect(documentName({ fileName: null, title: "PR 4" })).toBe("PR 4");
		expect(kindLabel({ kind: "text", fileName: "deploy.yaml" })).toBe("YAML");
		expect(kindLabel({ kind: "text", fileName: "notes.txt" })).toBe("Text");
		expect(kindLabel({ kind: "file", fileName: "c.docx" })).toBe("Word");
		expect(kindColumn({ kind: "pdf", fileName: "a.pdf", pages: 24 })).toBe(
			"PDF · 24 p.",
		);
		expect(codeLanguage("deploy.yml")).toBe("yaml");
		expect(codeLanguage("notes.txt")).toBeUndefined();
	});

	it("counts the rows of a page and the pages", () => {
		expect(rangeText(0, 50, 104)).toBe("1–50 of 104");
		expect(rangeText(2, 4, 104)).toBe("101–104 of 104");
		expect(rangeText(0, 0, 0)).toBe("0 of 0");
		expect(pageCount(104)).toBe(3);
		expect(pageCount(0)).toBe(1);
	});

	it("says what a scanned folder holds, most first", () => {
		expect(
			scanText({
				files: 46,
				extensions: {
					".pdf": 29,
					".md": 12,
					".png": 1,
					".jpg": 1,
					".yaml": 2,
					".html": 1,
				},
				skipped: [],
				waiting: [],
			}),
		).toBe("29 PDF, 12 Markdown, 2 images, 2 YAML, 1 web page");
	});
});

describe("processingSteps", () => {
	it("lists every step with its last note and model, failed or waiting", () => {
		const steps = processingSteps([
			{
				stage: "extract",
				at: 1,
				note: "PDF text layer · 24 pages",
				model: null,
			},
			{ stage: "enrich", at: 2, note: "failed: no model", model: "Qwen3.5 2B" },
			{ stage: "enrich", at: 3, note: "Summary", model: "Qwen3.5 2B" },
		]);
		expect(steps.map((step) => [step.label, step.text, step.state])).toEqual([
			["Text", "PDF text layer · 24 pages", "done"],
			["OCR", "", "waiting"],
			["Summary and tags", "Summary · Qwen3.5 2B", "done"],
			["Passages", "", "waiting"],
			["Search index", "", "waiting"],
		]);
	});
});

describe("seekTerms", () => {
	it("tries the query as typed, then its longer words, longest first", () => {
		expect(seekTerms(' "rollback"  production in prod ')).toEqual([
			"rollback production in prod",
			"production",
			"rollback",
			"prod",
		]);
		expect(seekTerms("deploy")).toEqual(["deploy"]);
		expect(seekTerms("  ")).toEqual([]);
	});
});
