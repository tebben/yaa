import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Block } from "@yaa/contracts/kb";
import {
	chunkBlocks,
	cropMarked,
	extractHtml,
	extractMarkdown,
	matchExpression,
	openKnowledgeBase,
	parseMarks,
} from "@yaa/kb";
import { afterEach, describe, expect, it } from "vitest";

const paragraph = (text: string): Block => ({
	type: "paragraph",
	text,
	level: 0,
	page: null,
});

describe("extractMarkdown", () => {
	it("reads headings, lists, tables and fenced code, and the front matter's title", () => {
		const { blocks, title } = extractMarkdown(
			"---\ntitle: Deploy rules\n---\n# Releases\n\nShip from main.\n\n- tag it\n- wait\n\n| a | b |\n|---|---|\n\n```sh\n# not a heading\n```\n",
		);
		expect(title).toBe("Deploy rules");
		expect(blocks.map((b) => [b.type, b.level])).toEqual([
			["heading", 1],
			["paragraph", 0],
			["list", 0],
			["table", 0],
			["code", 0],
		]);
		expect(blocks[3]?.text).toBe("a | b");
		expect(blocks[4]?.text).toBe("# not a heading");
	});
});

describe("extractHtml", () => {
	it("keeps the structure and leaves out the doctype and scripts", () => {
		const { blocks, title } = extractHtml(
			"<!doctype html><html><head><title>Freeze &amp; rules</title><script>x()</script></head><body><h2>Dates</h2><p>No deploys</p><table><tr><td>Mon</td><td>9</td></tr></table></body></html>",
		);
		expect(title).toBe("Freeze & rules");
		expect(blocks).toEqual([
			{ type: "heading", text: "Dates", level: 2, page: null },
			{ type: "paragraph", text: "No deploys", level: 0, page: null },
			{ type: "table", text: "Mon | 9", level: 0, page: null },
		]);
	});
});

describe("chunkBlocks", () => {
	it("splits at headings and keeps each chunk's heading path", () => {
		const chunks = chunkBlocks([
			{ type: "heading", text: "Releases", level: 1, page: 1 },
			paragraph("Ship from main."),
			{ type: "heading", text: "Production", level: 2, page: 2 },
			paragraph("Two approvals."),
			{ type: "heading", text: "Rollback", level: 1, page: 3 },
			paragraph("Run the old tag."),
		]);
		expect(chunks.map((c) => [c.headingPath, c.text])).toEqual([
			[["Releases"], "Ship from main."],
			[["Releases", "Production"], "Two approvals."],
			[["Rollback"], "Run the old tag."],
		]);
	});

	it("keeps chunks near the target size and splits long paragraphs at sentences", () => {
		const sentence = "This sentence is about forty characters. ";
		const chunks = chunkBlocks([paragraph(sentence.repeat(120))]);
		expect(chunks.length).toBeGreaterThan(2);
		for (const chunk of chunks) {
			expect(chunk.text.length).toBeLessThanOrEqual(2400);
			expect(chunk.text.endsWith(".")).toBe(true);
		}
	});
});

describe("queries and marks", () => {
	it("quotes every word so nothing is syntax, the last as a prefix", () => {
		expect(matchExpression(["deploy", "OR"], "and")).toBe('"deploy" "OR"*');
		expect(matchExpression(["a", "b"], "or")).toBe('"a" OR "b"*');
		expect(matchExpression([], "and")).toBeNull();
	});

	it("parses highlight markers and crops round the first match", () => {
		const marked = parseMarks(`${"x ".repeat(100)}\u0002deploy\u0003 now`);
		expect(marked.marks).toEqual([[200, 206]]);
		const cropped = cropMarked(marked, 40);
		const [range] = cropped.marks;
		expect(range).toBeDefined();
		if (range !== undefined) {
			expect(cropped.text.slice(range[0], range[1])).toBe("deploy");
		}
		expect(cropped.text.startsWith("…")).toBe(true);
	});
});

describe("openKnowledgeBase", () => {
	let dir = "";
	afterEach(() => {
		if (dir !== "") rmSync(dir, { recursive: true, force: true });
	});

	const open = () => {
		dir = mkdtempSync(join(tmpdir(), "yaa-kb-"));
		let at = 1000;
		return openKnowledgeBase({
			dir: join(dir, "kb"),
			spaces: [
				{
					id: "personal",
					kind: "personal",
					name: "Personal",
					privacy: "local",
				},
				{ id: "work", kind: "work", name: "Work", privacy: "agents" },
			],
			onChange: () => undefined,
			onError: (message, error) => {
				throw new Error(message, { cause: error });
			},
			now: () => (at += 1),
		});
	};

	it("ingests a file and finds it by keyword, with its heading path, in the spaces asked, and keeps a title the user gave", async () => {
		const kb = open();
		const file = join(dir, "handbook.md");
		writeFileSync(
			file,
			"# Releases\n\n## Production\n\nA production deploy starts from a signed tag.\n",
		);
		await kb.ingestFiles("work", [file]);
		kb.ingestText("personal", "Café notes", "The café deploys nothing.");
		await kb.idle();

		const found = kb.search({ query: "deploy production", spaces: ["work"] });
		expect(found.passages).toHaveLength(1);
		const [hit] = found.passages;
		expect(hit?.document.title).toBe("Releases");
		expect(hit?.headingPath).toEqual(["Releases", "Production"]);
		expect(kb.search({ query: "cafe", spaces: ["work"] }).passages).toEqual([]);
		const pasted = kb.search({ query: "cafe" }).passages;
		expect(pasted.map((passage) => passage.document.title)).toEqual([
			"Café notes",
		]);
		expect(kb.document(hit?.document.id ?? 0).document.status).toBe("ready");
		kb.close();
	});

	it("puts matching facts first, keeps proposed ones out until accepted, and pins them to projects", () => {
		const kb = open();
		kb.saveFact(undefined, {
			space: "work",
			title: "Deploys go through the pipeline",
			body: "Never deploy by hand.",
			appliesTo: { projects: ["p1"], paths: [], keywords: [] },
		});
		const proposed = kb.proposeFact(
			{
				space: "work",
				title: "Run the fuzzer",
				body: "Before merging deploys.",
			},
			"Fake agent",
		);
		expect(kb.search({ query: "deploy" }).facts).toHaveLength(1);
		kb.acceptFact(proposed.id);
		expect(kb.search({ query: "deploy" }).facts).toHaveLength(2);
		expect(kb.pinnedFacts(["work"], "p1").map((f) => f.title)).toEqual([
			"Deploys go through the pipeline",
		]);
		expect(kb.pinnedFacts(["personal"], "p1")).toEqual([]);
		kb.close();
	});

	it("syncs a folder again only for files whose content changed, and a delete takes its passages", async () => {
		const kb = open();
		const folder = join(dir, "docs");
		mkdirSync(folder);
		writeFileSync(join(folder, "a.txt"), "Alpha rules\n\nKeep the alpha.");
		writeFileSync(join(folder, "b.xlsx"), "not read");
		const source = await kb.addSource(folder, "work", "once");
		await kb.idle();
		expect(source.documents).toBe(1);
		expect(await kb.syncSource(source.id)).toBe(0);

		writeFileSync(join(folder, "a.txt"), "Alpha rules\n\nKeep the beta.");
		utimesSync(join(folder, "a.txt"), new Date(), new Date(Date.now() + 5000));
		expect(await kb.syncSource(source.id)).toBe(1);
		await kb.idle();
		expect(kb.search({ query: "beta" }).passages).toHaveLength(1);

		const [document] = kb.documents("work", 0, 10).documents;
		kb.deleteDocument(document?.id ?? 0);
		expect(kb.search({ query: "beta" }).passages).toEqual([]);
		kb.close();
	});

	it("fails a document it cannot read, with the error, and keeps the rest going", async () => {
		const kb = open();
		const file = join(dir, "broken.pdf");
		writeFileSync(file, "not a pdf");
		const [id] = await kb.ingestFiles("work", [file]);
		await kb.idle();
		const { document } = kb.document(id ?? 0);
		expect(document.status).toBe("failed");
		expect(kb.activity().failed).toHaveLength(1);
		kb.close();
	});
});
