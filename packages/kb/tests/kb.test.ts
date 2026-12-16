import { createHash } from "node:crypto";
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import {
	type Block,
	type KbContributions,
	type SourcePage,
	type SourceTarget,
	sourceFilter,
} from "@yaa/contracts/kb";
import { modelChoiceKey } from "@yaa/contracts/settings";
import {
	characterErrorRate,
	chunkBlocks,
	cropMarked,
	type Describer,
	describePrompt,
	detectLanguage,
	docTagsBlocks,
	download,
	type Embedder,
	enrich,
	extractHtml,
	extractMarkdown,
	findDate,
	fuseRanks,
	type KnowledgeBaseOptions,
	type ModelCalls,
	type Models,
	matchExpression,
	openKnowledgeBase,
	type PageReader,
	parseDescription,
	parseMarks,
	type Reranker,
	toInt8,
	unfenced,
	withDescription,
} from "@yaa/kb";
import { getLoadablePath } from "sqlite-vec";
import { afterEach, describe, expect, it } from "vitest";

// A source filter that keeps everything.
const everything = sourceFilter.parse({});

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

	it("takes a note's tags, date and other keys from its front matter, its inline tags, and reads wikilinks as their text", () => {
		const found = extractMarkdown(
			[
				"---",
				"date: 2026-12-14",
				"tags: [daily, Family]",
				"place: Utrecht",
				"people:",
				"  - Anna",
				"  - Bas",
				"aliases: [today]",
				"---",
				"Lunch with [[Anna Smit|Anna]] at [[Café]] #food #2026",
				"",
				"```",
				"#not-a-tag",
				"```",
			].join("\n"),
		);
		expect(found.date).toBe(Date.UTC(2026, 11, 14));
		expect(found.tags).toEqual(["daily", "Family", "food"]);
		expect(found.properties).toEqual([
			["date", "2026-12-14"],
			["place", "Utrecht"],
			["people", "Anna, Bas"],
		]);
		expect(found.blocks[0]?.text).toBe("Lunch with Anna at Café #food #2026");
	});

	it("leaves a block that is not YAML of keys in the text", () => {
		const found = extractMarkdown("---\n- one\n---\nBody");
		expect(found.properties).toEqual([]);
		expect(found.blocks.map((b) => b.text)).toEqual(["Body"]);
		expect(extractMarkdown("---\n: [\n---\nBody").blocks[0]?.text).toBe(
			"---\n: [\n---\nBody",
		);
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

describe("fuseRanks", () => {
	it("ranks an id high in both lists over one at the top of only one", () => {
		const fused = fuseRanks([
			[1, 2, 3],
			[3, 4, 1],
		]);
		expect(fused.map((hit) => hit.id)).toEqual([1, 3, 2, 4]);
		expect(fused[0]?.score).toBeCloseTo(1 / 61 + 1 / 63);
	});
});

describe("enrich", () => {
	it("finds dates as English, Dutch and French write them", () => {
		const day = (text: string) => {
			const found = findDate(text);
			return found === null ? null : new Date(found).toISOString().slice(0, 10);
		};
		expect(day("scan-2024-03-15.pdf")).toBe("2024-03-15");
		expect(day("Factuur 15-03-2026")).toBe("2026-03-15");
		expect(day("Signé le 1er mars 2026")).toBe("2026-03-01");
		expect(day("Signed March 15, 2026")).toBe("2026-03-15");
		expect(day("Ingangsdatum 12 maart 2026, of 2027-01-01")).toBe("2026-03-12");
		expect(day("2026-02-30")).toBeNull();
	});

	it("tells English, Dutch and French apart, and stays quiet on too little text", () => {
		expect(
			detectLanguage(
				"Welkom bij het team. In de eerste week krijg je een laptop en een account, en je maakt kennis met de mensen van je project. Vraag het gerust als er iets niet duidelijk is.",
			),
		).toBe("nl");
		expect(
			detectLanguage(
				"Bienvenue dans l'équipe. La première semaine, vous recevez un ordinateur et un compte, et vous rencontrez les personnes de votre projet. Posez des questions sur le reste.",
			),
		).toBe("fr");
		expect(detectLanguage("Total due 42")).toBeNull();
	});

	it("titles a Markdown note without a heading by its name", () => {
		expect(
			enrich({
				fileName: "2026-12-13.md",
				blocks: [paragraph("Dinner at Noor's.")],
			}).title,
		).toBe("2026-12-13");
	});

	it("takes the first heading as title and the first sentence as summary, and gives no tags", () => {
		expect(
			enrich({
				fileName: "notes-20260301.txt",
				blocks: [
					paragraph("Short"),
					{ type: "heading", text: "Onboarding", level: 1, page: null },
					paragraph(
						"New people get a laptop on their first day. The rest follows.",
					),
				],
			}),
		).toEqual({
			title: "Onboarding",
			summary: "New people get a laptop on their first day.",
			date: Date.UTC(2026, 2, 1),
			language: null,
			tags: [],
			suggested: [],
		});
	});
});

describe("model enrichment", () => {
	it("asks about the start of the document and takes the answer over the rules, but not a bad language or the date", () => {
		const prompt = describePrompt([paragraph("x".repeat(10_000))], {
			existing: ["Café"],
			suggest: true,
		});
		expect(prompt.length).toBeLessThan(7000);
		expect(prompt).toContain("ISO 639-1");
		expect(prompt).toContain(": Café");
		const rules = {
			title: "Notes",
			summary: "First sentence.",
			date: 5,
			language: "en",
			tags: [],
			suggested: [],
		};
		expect(
			withDescription(
				rules,
				{
					title: "  Parking hours ",
					summary: "",
					language: "Dutch",
					tags: ["café", "Invented"],
					suggested: [
						"Opening hours",
						"parking",
						" Car park ",
						"car park",
						"Fees",
						"Extra",
					],
				},
				{
					existing: ["Parking", "Café"],
					suggest: true,
					dismissed: ["opening hours"],
				},
			),
		).toEqual({
			title: "Parking hours",
			summary: "First sentence.",
			date: 5,
			language: "en",
			tags: ["Café"],
			suggested: ["Car park", "Fees", "Extra"],
		});
	});

	it("suggests nothing new where the space does not ask for it", () => {
		expect(
			describePrompt([paragraph("Parking")], {
				existing: [],
				suggest: false,
			}),
		).toContain("an empty list");
		expect(
			withDescription(
				{
					title: null,
					summary: null,
					date: null,
					language: null,
					tags: [],
					suggested: [],
				},
				{
					title: "Parking",
					summary: "Parking.",
					language: "en",
					tags: ["Parking"],
					suggested: ["Car park"],
				},
				{ existing: ["Parking"], suggest: false, dismissed: [] },
			),
		).toMatchObject({ tags: ["Parking"], suggested: [] });
	});
});

describe("toInt8", () => {
	it("scales a vector by its largest value, which keeps its direction", () => {
		expect([...toInt8([0.02, -0.04, 0.01])]).toEqual([64, -127, 32]);
		expect([...toInt8([0, 0])]).toEqual([0, 0]);
	});
});

describe("OCR answers", () => {
	it("reads DocTags into blocks without their locations", () => {
		const blocks = docTagsBlocks(
			"<doctag><section_header_level_1><loc_1><loc_2>Prijzen</section_header_level_1><text><loc_3>Alle bedragen in euro.</text><otsl><ched>Item<ched>Prijs<nl><fcel>Koffie<fcel>2,50<nl></otsl></doctag>",
		);
		expect(blocks.map((b) => [b.type, b.text])).toEqual([
			["heading", "Prijzen"],
			["paragraph", "Alle bedragen in euro."],
			["table", "Item | Prijs\nKoffie | 2,50"],
		]);
	});

	it("measures the character error rate, white space aside", () => {
		expect(characterErrorRate("Total  due\n42", "Total due 42")).toBe(0);
		expect(characterErrorRate("Tota1 due", "Total due")).toBeCloseTo(1 / 9);
		expect(characterErrorRate("", "")).toBe(0);
	});
});

describe("download", () => {
	let dir = "";
	afterEach(() => {
		if (dir !== "") rmSync(dir, { recursive: true, force: true });
	});
	const bytes = new TextEncoder().encode("model weights");
	const artifact = {
		url: "https://example.invalid/model.gguf",
		sha256: "",
		bytes: bytes.length,
		name: "model.gguf",
		archive: false,
	};
	const serve = (body: Uint8Array) => async () => new Response(body);

	it("keeps a file only when its size and SHA-256 are the pinned ones", async () => {
		dir = mkdtempSync(join(tmpdir(), "yaa-models-"));
		const pinned = {
			...artifact,
			sha256: createHash("sha256").update(bytes).digest("hex"),
		};
		const signal = new AbortController().signal;
		const seen: number[] = [];
		const path = await download({
			artifact: pinned,
			dir,
			fetch: serve(bytes),
			signal,
			onProgress: (received) => seen.push(received),
		});
		expect(readFileSync(path, "utf8")).toBe("model weights");
		expect(seen.at(-1)).toBe(bytes.length);

		const other = { ...pinned, name: "other.gguf" };
		await expect(
			download({
				artifact: other,
				dir,
				fetch: serve(new TextEncoder().encode("model weighty")),
				signal,
				onProgress: () => undefined,
			}),
		).rejects.toThrow("not the pinned file");
		expect(readdirSync(dir)).toEqual(["model.gguf"]);
	});
});

// Words of one concept land on one axis, so "automobile" is near "car"
// without sharing a word with it.
const CONCEPTS = [
	["car", "cars", "automobile", "vehicle"],
	["deploy", "release", "ship"],
];
const fakeEmbedder: Embedder = {
	model: "fake",
	name: "Fake embedder",
	dimensions: 8,
	embed: async (texts) =>
		texts.map((text) => {
			const vector = Array.from({ length: 8 }, () => 0);
			for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
				const concept = CONCEPTS.findIndex((list) => list.includes(word));
				const axis = concept >= 0 ? concept : 2 + (word.length % 6);
				vector[axis] = (vector[axis] ?? 0) + (concept >= 0 ? 1 : 0.05);
			}
			return toInt8(vector);
		}),
};

// Reads every page as the same short note.
const fakeReader: PageReader = {
	model: "fake-ocr",
	name: "Fake OCR",
	read: async () => [
		{ type: "heading", text: "Invoice", level: 1, page: null },
		{ type: "paragraph", text: "Total due: 42 euro.", level: 0, page: null },
	],
};

// Describes in Spanish, and fails on a document about failing.
const fakeDescriber: Describer = {
	model: "fake-text",
	name: "Fake writer",
	describe: async (blocks) => {
		if (blocks.some((block) => block.text.includes("fail"))) {
			throw new Error("out of memory");
		}
		return {
			title: "Horario del aparcamiento",
			summary: "Cuándo cierra el aparcamiento.",
			language: "es",
			tags: ["parking", "made up"],
			suggested: ["Opening hours"],
		};
	},
};

// Ranks a passage by how often it says "night".
const fakeReranker: Reranker = {
	model: "fake-rerank",
	name: "Fake reranker",
	rerank: async (_query, texts) =>
		texts.map((text) => (text.match(/night/g) ?? []).length / 10),
};

const fakeModels = (): Models & { on: Set<string> } => {
	const models = {
		on: new Set<string>(),
		list: () => [],
		download: async (id: string) => {
			models.on.add(id);
		},
		remove: async (id: string) => {
			models.on.delete(id);
		},
		embedder: () => (models.on.has("fake") ? fakeEmbedder : undefined),
		reader: (choice: string) =>
			models.on.has("fake-ocr") && choice !== "off" ? fakeReader : undefined,
		reranker: () => (models.on.has("fake-rerank") ? fakeReranker : undefined),
		describer: (choice: string) =>
			models.on.has("fake-text") && choice !== "off"
				? fakeDescriber
				: undefined,
		close: () => undefined,
	};
	return models;
};

// An agent's model and a model server's, as a space picks them.
const AGENT = modelChoiceKey({ provider: "fake", model: "m" });
const SERVER = modelChoiceKey({ server: "home", model: "vision" });

// The models: read every page as a receipt and describe every document the
// same way, saying which space asked, on what, and whether it sent an image.
const fakeAgent = (): ModelCalls & { calls: string[] } => {
	const calls: string[] = [];
	return {
		calls,
		complete: async (space, model, _prompt, images) => {
			calls.push(
				`${space}:${"server" in model ? "server:" : ""}${images.length > 0 ? "page" : "text"}`,
			);
			return images.length > 0
				? "```markdown\n# Receipt\n\nPaid by card.\n```"
				: 'Here it is:\n```json\n{"title": "Agent title", "summary": "What the agent says.", "language": "en", "tags": ["parking"], "suggested": ["Receipts"]}\n```';
		},
	};
};

const DAY = 24 * 60 * 60_000;

describe("agent answers", () => {
	it("takes the text out of a code fence and the JSON out of the reply", () => {
		expect(unfenced("```md\n# A\n\nB\n```\n")).toBe("# A\n\nB");
		expect(unfenced("# A")).toBe("# A");
		expect(
			parseDescription(
				'Sure. {"title": "T", "summary": "S", "language": "nl", "tags": [], "suggested": []} Done.',
			).language,
		).toBe("nl");
		expect(() => parseDescription("No idea.")).toThrow("no JSON object");
	});
});

const NO_CONTRIBUTIONS: KbContributions = {
	extractors: [],
	ocrEngines: [],
	sources: [],
};

describe("openKnowledgeBase", () => {
	let dir = "";
	let at = 1000;
	afterEach(() => {
		if (dir !== "") rmSync(dir, { recursive: true, force: true });
	});

	const open = (
		models: Models = fakeModels(),
		model: ModelCalls = fakeAgent(),
		outside: Partial<
			Pick<
				KnowledgeBaseOptions,
				| "plugins"
				| "contributions"
				| "fetch"
				| "drive"
				| "onIngested"
				| "onSynced"
				| "onAccessAnswered"
				| "spaces"
				| "servers"
			>
		> = {},
	) => {
		dir = mkdtempSync(join(tmpdir(), "yaa-kb-"));
		at = 1000;
		return openKnowledgeBase({
			dir: join(dir, "kb"),
			vecExtension: getLoadablePath(),
			models,
			model,
			plugins: {
				extract: () => Promise.reject(new Error("No plugins here")),
				ocr: () => Promise.reject(new Error("No plugins here")),
			},
			contributions: NO_CONTRIBUTIONS,
			servers: [],
			fetch: () => Promise.reject(new Error("No sources here")),
			drive: {
				list: () => Promise.reject(new Error("No drives here")),
				read: () => Promise.reject(new Error("No drives here")),
				settle: () => Promise.reject(new Error("No drives here")),
			},
			onIngested: () => undefined,
			onSynced: () => undefined,
			onAccessAnswered: () => undefined,
			// Personal and Work are there from the start.
			spaces: [],
			...outside,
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

		const found = await kb.search({
			query: "deploy production",
			spaces: ["work"],
		});
		expect(found.passages).toHaveLength(1);
		const [hit] = found.passages;
		expect(hit?.document.title).toBe("Releases");
		expect(hit?.headingPath).toEqual(["Releases", "Production"]);
		expect(
			(await kb.search({ query: "cafe", spaces: ["work"] })).passages,
		).toEqual([]);
		const pasted = (await kb.search({ query: "cafe" })).passages;
		expect(pasted.map((passage) => passage.document.title)).toEqual([
			"Café notes",
		]);
		expect(kb.document(hit?.document.id ?? 0).document).toMatchObject({
			status: "ready",
			summary: "A production deploy starts from a signed tag.",
		});
		kb.close();
	});

	it("names a file by its first heading and dates it by its name, but keeps what the user set, the summary until handed back", async () => {
		const kb = open();
		const file = join(dir, "minutes-2026-03-15.txt");
		writeFileSync(
			file,
			"Board meeting\n\nThe board agreed on the budget for next year.",
		);
		const [id] = await kb.ingestFiles("work", [file]);
		await kb.idle();
		expect(kb.document(id ?? 0).document).toMatchObject({
			title: "Board meeting",
			date: Date.UTC(2026, 2, 15),
		});

		kb.updateDocument({
			id: id ?? 0,
			title: "Minutes",
			date: 0,
			summary: "The budget.",
		});
		kb.retryDocuments({ ids: [id ?? 0] });
		await kb.idle();
		expect(kb.document(id ?? 0).document).toMatchObject({
			title: "Minutes",
			date: 0,
			summary: "The budget.",
		});

		kb.updateDocument({ id: id ?? 0, summary: null });
		kb.retryDocuments({ ids: [id ?? 0] });
		await kb.idle();
		expect(kb.document(id ?? 0).document.summary).toBe(
			"The board agreed on the budget for next year.",
		);
	});

	it("puts matching facts first, keeps proposed ones out until accepted, and pins them to projects", async () => {
		const kb = open();
		kb.saveFact(undefined, {
			space: "work",
			title: "Deploys go through the pipeline",
			body: "Never deploy by hand.",
			appliesTo: { projects: ["p1"], paths: [], keywords: [] },
		});
		const proposed = kb.addFact(
			{
				space: "work",
				title: "Run the fuzzer",
				body: "Before merging deploys.",
			},
			"Fake agent",
			"proposed",
		);
		expect((await kb.search({ query: "deploy" })).facts).toHaveLength(1);
		kb.acceptFact(proposed.id);
		expect((await kb.search({ query: "deploy" })).facts).toHaveLength(2);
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
		const source = await kb.addSource(
			{ kind: "folder", ref: folder },
			"docs",
			"work",
			"once",
			everything,
		);
		await kb.idle();
		expect(source.documents).toBe(1);
		expect(await kb.syncSource(source.id)).toBe(0);

		writeFileSync(join(folder, "a.txt"), "Alpha rules\n\nKeep the beta.");
		utimesSync(join(folder, "a.txt"), new Date(), new Date(Date.now() + 5000));
		expect(await kb.syncSource(source.id)).toBe(1);
		await kb.idle();
		expect((await kb.search({ query: "beta" })).passages).toHaveLength(1);

		const [document] = kb.documents("work", {}, 0, 10).documents;
		kb.deleteDocuments({ ids: [document?.id ?? 0] });
		expect((await kb.search({ query: "beta" })).passages).toEqual([]);
		kb.close();
	});

	it("scans a folder before it is added, keeps a Watch folder in step with its files, and does not add what the user deleted until restored", async () => {
		const kb = open();
		const folder = join(dir, "handbooks");
		mkdirSync(join(folder, "legal"), { recursive: true });
		writeFileSync(join(folder, "a.md"), "# Alpha\n\nKeep the alpha.");
		writeFileSync(join(folder, "b.txt"), "Beta notes.");
		writeFileSync(join(folder, "legal", "c.md"), "# Gamma\n\nTerms.");
		writeFileSync(join(folder, "budget.xlsx"), "not read");
		const target = { kind: "folder" as const, ref: folder };
		expect(await kb.scanFolder(target, true, 0)).toEqual({
			files: 3,
			extensions: { ".md": 2, ".txt": 1 },
			skipped: ["budget.xlsx"],
			waiting: [],
		});
		expect((await kb.scanFolder(target, false, 0)).files).toBe(2);

		const source = await kb.addSource(
			{ kind: "folder", ref: folder },
			"handbooks",
			"work",
			"watch",
			{ ...everything, subfolders: false },
		);
		await kb.idle();
		expect(source).toMatchObject({ documents: 2, skipped: ["budget.xlsx"] });

		const titles = () =>
			kb
				.documents("work", {}, 0, 10)
				.documents.map((d) => d.fileName)
				.sort();
		const [alpha] = kb
			.documents("work", {}, 0, 10)
			.documents.filter((d) => d.fileName === "a.md");
		kb.deleteDocuments({ ids: [alpha?.id ?? 0] });
		rmSync(join(folder, "b.txt"));
		await kb.syncSource(source.id);
		expect(titles()).toEqual([]);
		expect(kb.sources()[0]?.deleted).toBe(1);

		await kb.restoreSource(source.id);
		expect(titles()).toEqual(["a.md"]);
		expect(kb.sources()[0]?.deleted).toBe(0);
		await kb.idle();
		expect(kb.documents("work", { statuses: ["ready"] }, 0, 10).total).toBe(1);
		expect(
			kb.documents("work", { statuses: ["failed", "processing"] }, 0, 10).total,
		).toBe(0);
		kb.close();
	});

	it("reads a drive folder's files once unchanged long enough, moves each once stored, skips content it has, and leaves a file that changed since it was read", async () => {
		const note = (
			id: string,
			name: string,
			text: string,
			changedAt: number,
		) => ({
			id,
			path: `/inbox/${name}`,
			name,
			size: null,
			changedAt,
			revision: `${id}1`,
			text,
		});
		const hour = 60 * 60_000;
		const drive = [
			note("a", "a.md", "# Alpha\n\nKept.", 0),
			note("b", "b.md", "# Beta\n\nStill typing.", 10 * hour - 60_000),
			note("c", "c.md", "# Alpha\n\nKept.", 0),
			note("d", "d.md", "# Delta\n\nEdited while read.", 0),
			note("x", "x.xlsx", "not read", 0),
		];
		const listed: string[] = [];
		const kb = open(fakeModels(), fakeAgent(), {
			drive: {
				list: async (ref, subfolders) => {
					listed.push(`${ref}:${subfolders}`);
					return drive
						.filter((file) => file.path.startsWith("/inbox/"))
						.map(({ text: _, ...file }) => ({ ...file }));
				},
				read: async (_ref, path) => {
					const file = drive.find((f) => f.path === path);
					if (file === undefined) throw new Error(`No ${path}`);
					if (file.id === "d" && file.revision === "d1") file.revision = "d2";
					return new TextEncoder().encode(file.text);
				},
				settle: async (_ref, path, revision, how) => {
					const file = drive.find((f) => f.path === path);
					if (file === undefined || file.revision !== revision) return false;
					if (how.action === "trash") drive.splice(drive.indexOf(file), 1);
					else file.path = `${how.to}/${file.name}`;
					return true;
				},
			},
		});
		at = 10 * hour;
		const target = { kind: "files" as const, ref: "drive:/inbox" };
		expect(await kb.scanFolder(target, true, 60)).toMatchObject({
			files: 4,
			skipped: ["x.xlsx"],
			waiting: ["b.md"],
		});
		const source = await kb.addSource(target, "Inbox", "personal", "watch", {
			...everything,
			afterIngest: { action: "move", to: "/done" },
			unchangedFor: 60,
		});
		await kb.idle();
		expect(source).toMatchObject({ documents: 2, waiting: ["b.md"] });
		expect(drive.map((f) => f.path)).toEqual([
			"/done/a.md",
			"/inbox/b.md",
			"/done/c.md",
			"/inbox/d.md",
			"/inbox/x.xlsx",
		]);
		const batches = kb.activity().batches;
		expect(batches).toHaveLength(1);
		const [batch] = batches;
		expect(batch?.settled.map((f) => [f.name, f.outcome])).toEqual([
			["a.md", "moved"],
			["c.md", "moved"],
			["d.md", "changed"],
		]);

		at = 12 * hour;
		await kb.syncSource(source.id);
		await kb.idle();
		expect(
			drive.filter((f) => f.path.startsWith("/inbox/")).map((f) => f.name),
		).toEqual(["x.xlsx"]);
		const documents = kb.documents("personal", {}, 0, 10).documents;
		expect(documents.map((d) => [d.fileName, d.settled?.to]).sort()).toEqual([
			["a.md", "/done"],
			["b.md", "/done"],
			["d.md", "/done"],
		]);
		expect(kb.sources()[0]?.waiting).toEqual([]);
		expect(listed).toEqual([
			"drive:/inbox:true",
			"drive:/inbox:true",
			"drive:/inbox:true",
		]);
		kb.close();
	});

	it("moves a folder's files once stored but won't trash them", async () => {
		const kb = open();
		const folder = join(dir, "inbox");
		const done = join(dir, "done");
		mkdirSync(folder);
		writeFileSync(join(folder, "a.md"), "# Alpha\n\nKept.");
		await expect(
			kb.addSource({ kind: "folder", ref: folder }, "Inbox", "work", "once", {
				...everything,
				afterIngest: { action: "trash" },
			}),
		).rejects.toThrow("can't trash");
		await kb.addSource(
			{ kind: "folder", ref: folder },
			"Inbox",
			"work",
			"once",
			{
				...everything,
				afterIngest: { action: "move", to: done },
			},
		);
		await kb.idle();
		expect(readdirSync(folder)).toEqual([]);
		expect(readdirSync(done)).toEqual(["a.md"]);
		expect(kb.documents("work", { statuses: ["ready"] }, 0, 10).total).toBe(1);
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
		expect(kb.activity()).toMatchObject({
			jobs: [{ document: id, state: "failed", stage: "extract" }],
			batches: [{ label: "Added by hand", total: 1, left: 1, failed: 1 }],
		});
		kb.close();
	});

	it("ranks by meaning once the embedding model is there, embeds what came before, and goes back to keywords when it is removed", async () => {
		const models = fakeModels();
		const kb = open(models);
		kb.ingestText("work", "Parking", "The car park closes at night.");
		kb.ingestText("work", "Lunch", "Soup is served at noon.");
		kb.ingestText("personal", "Garage", "My car needs new tyres.");
		await kb.idle();
		const before = await kb.search({ query: "automobile" });
		expect(before.semantic).toBe(false);
		expect(before.passages).toEqual([]);

		kb.downloadModel("fake");
		await new Promise((resolve) => setImmediate(resolve));
		await kb.idle();
		const found = await kb.search({ query: "automobile", spaces: ["work"] });
		expect(found.semantic).toBe(true);
		expect(found.passages[0]?.document.title).toBe("Parking");
		const narrowed = await kb.search({
			query: "automobile",
			kinds: ["text"],
			tags: ["none"],
		});
		expect(narrowed.semantic).toBe(true);
		expect(narrowed.passages).toEqual([]);
		expect(found.passages[0]?.snippet.marks).toEqual([]);
		expect(
			found.passages.map((passage) => passage.document.space),
		).not.toContain("personal");

		const [garage] = kb.documents("personal", {}, 0, 10).documents;
		kb.moveDocuments({ ids: [garage?.id ?? 0] }, "work");
		await kb.idle();
		const moved = await kb.search({ query: "automobile", spaces: ["work"] });
		expect(moved.passages.map((passage) => passage.document.title)).toContain(
			"Garage",
		);

		kb.deleteDocuments({ ids: [found.passages[0]?.document.id ?? 0] });
		const gone = await kb.search({ query: "automobile", spaces: ["work"] });
		expect(
			gone.passages.map((passage) => passage.document.title),
		).not.toContain("Parking");

		await kb.removeModel("fake");
		expect((await kb.search({ query: "automobile" })).semantic).toBe(false);
		kb.close();
	});

	it("describes what came before once a summary model is there, and keeps the rules when it fails", async () => {
		const models = fakeModels();
		const kb = open(models);
		const parking = kb.ingestBytes(
			"work",
			"parking.txt",
			new TextEncoder().encode(
				"El aparcamiento cierra por la noche y abre a las siete.",
			),
		);
		const failing = kb.ingestBytes(
			"work",
			"failing.txt",
			new TextEncoder().encode("This note makes the model fail every time."),
		);
		await kb.idle();
		expect(kb.document(parking).document.summary).toBe(
			"El aparcamiento cierra por la noche y abre a las siete.",
		);

		kb.downloadModel("fake-text");
		await new Promise((resolve) => setImmediate(resolve));
		await kb.idle();
		expect(kb.document(parking).document).toMatchObject({
			title: "Horario del aparcamiento",
			summary: "Cuándo cierra el aparcamiento.",
			language: "es",
		});
		const failed = kb.document(failing);
		expect(failed.document).toMatchObject({
			status: "ready",
			summary: "This note makes the model fail every time.",
		});
		expect(failed.history.map((step) => step.note)).toContain(
			"a summary, by rules, as Fake writer failed: out of memory",
		);
		kb.close();
	});

	it("follows each space's settings: OCR and summaries off until picked, and no tags from rules", async () => {
		const models = fakeModels();
		models.on.add("fake-ocr");
		models.on.add("fake-text");
		const kb = open(models);
		kb.updateSpace("work", { ocr: "off", summary: "off" });
		// The tags the summary model picks from are those the space's
		// documents already have.
		const tagged = kb.ingestText("work", "Receipts", "A list of receipts.");
		kb.updateDocument({ id: tagged, tags: ["Parking", "Invoice"] });
		const scan = kb.ingestBytes(
			"work",
			"scan.png",
			await createCanvas(40, 20).encode("png"),
		);
		const note = kb.ingestText(
			"work",
			"Parking",
			"The parking closes at night and opens at seven.",
		);
		await kb.idle();
		expect(kb.document(scan).document.waitingOcr).toBe(1);
		expect(kb.document(scan).history.map((step) => step.note)).toContain(
			"1 page waits while OCR is off for this space",
		);
		expect(kb.document(note).document).toMatchObject({
			summary: "The parking closes at night and opens at seven.",
			tags: [],
		});
		expect(kb.spaces().find((space) => space.id === "work")?.settings).toEqual({
			ocr: "off",
			summary: "off",
			expiryDays: null,
			suggestTags: false,
		});

		const handbook = kb.ingestText(
			"work",
			"Onboarding handbook",
			"New people get a laptop on their first day.",
		);
		await kb.idle();
		kb.updateDocument({
			id: tagged,
			tags: ["Parking", "Invoice", "onboarding"],
		});
		// A tag new to the space tags no document already there.
		expect(kb.document(handbook).document.tags).toEqual([]);

		kb.updateSpace("work", { ocr: "default", summary: "default" });
		await kb.idle();
		expect(kb.document(scan).document).toMatchObject({
			waitingOcr: 0,
			tags: [{ name: "Parking", origin: "model" }],
		});
		expect(kb.document(note).document).toMatchObject({
			summary: "Cuándo cierra el aparcamiento.",
			tags: [{ name: "Parking", origin: "model" }],
		});
		kb.close();
	});

	it("filters search and a space's documents by kind, language, tag and date, and counts the values there are", async () => {
		const models = fakeModels();
		const kb = open(models);
		const english = kb.ingestText(
			"work",
			"Deploy rules",
			"Every deploy goes through the pipeline, and the pipeline runs the tests before it deploys anything to the cloud. The team looks at it too.",
		);
		const dutch = kb.ingestText(
			"work",
			"Deploy regels",
			"Elke deploy gaat via de pipeline, en de pipeline draait de tests voordat het iets naar de cloud deployt. Het team kijkt er ook naar.",
		);
		const page = kb.ingestBytes(
			"work",
			"deploy.html",
			new TextEncoder().encode(
				"<h1>Budget</h1><p>The deploy budget for the year.</p>",
			),
		);
		await kb.idle();
		kb.updateDocument({ id: english, date: Date.UTC(2026, 0, 10) });
		kb.updateDocument({ id: dutch, date: Date.UTC(2025, 5, 1) });
		kb.updateDocument({ id: page, tags: ["Budget"] });
		kb.tagDocuments({ ids: [english, dutch] }, "Deploy", true);

		const titles = async (filter: object) =>
			(await kb.search({ query: "deploy", ...filter })).passages
				.map((passage) => passage.document.title)
				.toSorted();
		expect(await titles({})).toHaveLength(3);
		expect(await titles({ languages: ["nl"] })).toEqual(["Deploy regels"]);
		expect(await titles({ kinds: ["html"] })).toEqual(["Budget"]);
		expect(await titles({ tags: ["Budget"] })).toEqual(["Budget"]);
		expect(await titles({ from: Date.UTC(2026, 0, 1) })).toEqual([
			"Deploy rules",
		]);
		expect(
			await titles({ languages: ["en", "nl"], to: Date.UTC(2026, 0, 1) }),
		).toEqual(["Deploy regels"]);

		const listed = kb.documents("work", { tags: ["Deploy"] }, 0, 10);
		expect(listed.total).toBe(2);
		expect(kb.facets(["work"])).toEqual({
			kinds: [
				{ value: "text", documents: 2 },
				{ value: "html", documents: 1 },
			],
			languages: [
				{ value: "en", documents: 1 },
				{ value: "nl", documents: 1 },
			],
			tags: [
				{ value: "Deploy", documents: 2 },
				{ value: "Budget", documents: 1 },
			],
			sources: [],
		});
		expect(kb.facets([])).toEqual({
			kinds: [],
			languages: [],
			tags: [],
			sources: [],
		});
		kb.close();
	});

	it("puts the top passages in the reranker's order once it is there", async () => {
		const models = fakeModels();
		const kb = open(models);
		kb.ingestText("work", "Day", "The car park is open by day.");
		kb.ingestText(
			"work",
			"Night",
			"The car park closes at night, every night.",
		);
		await kb.idle();
		const fused = await kb.search({ query: "car park" });
		expect(fused.reranked).toBe(false);
		expect(fused.passages[0]?.relevance).toBeNull();

		models.on.add("fake-rerank");
		const found = await kb.search({ query: "car park" });
		expect(found.reranked).toBe(true);
		expect(found.passages.map((p) => p.document.title)).toEqual([
			"Night",
			"Day",
		]);
		// Its summary, in the context header, says it twice more.
		expect(found.passages[0]?.relevance).toBeCloseTo(0.4);
		kb.close();
	});

	it("keeps an image waiting for OCR, then reads it once an OCR model is there", async () => {
		const kb = open();
		const canvas = createCanvas(40, 20);
		const id = kb.ingestBytes("work", "scan.png", await canvas.encode("png"));
		await kb.idle();
		expect(kb.document(id).document).toMatchObject({
			status: "ready",
			waitingOcr: 1,
		});
		expect((await kb.search({ query: "invoice" })).passages).toEqual([]);

		kb.downloadModel("fake-ocr");
		await new Promise((resolve) => setImmediate(resolve));
		await kb.idle();
		const { document, blocks } = kb.document(id);
		expect(document.waitingOcr).toBe(0);
		expect(blocks.map((b) => [b.type, b.page])).toEqual([
			["heading", 1],
			["paragraph", 1],
		]);
		const [hit] = (await kb.search({ query: "invoice" })).passages;
		expect(hit?.pageFrom).toBe(1);
		kb.close();
	});
	it("hands scans and summaries to the agent only in spaces that allow agents, as their privacy says", async () => {
		const agent = fakeAgent();
		const kb = open(fakeModels(), agent);
		const png = await createCanvas(40, 20).encode("png");
		const tagged = kb.ingestText("work", "Parking", "Park at the back.");
		await kb.idle();
		kb.updateDocument({ id: tagged, tags: ["Parking"] });
		for (const space of ["work", "personal"]) {
			kb.updateSpace(space, {
				ocr: AGENT,
				summary: AGENT,
				suggestTags: true,
			});
		}
		const work = kb.ingestBytes("work", "scan.png", png);
		const personal = kb.ingestBytes("personal", "scan.png", png);
		await kb.idle();
		// The tagged note gets the agent's summary too, as the space now picks
		// it; Personal's scan waits.
		expect(agent.calls).toEqual(["work:text", "work:page", "work:text"]);
		expect(kb.document(work).document).toMatchObject({
			title: "Agent title",
			summary: "What the agent says.",
			tags: [{ name: "Parking", origin: "model" }],
			suggestedTags: ["Receipts"],
			waitingOcr: 0,
		});
		expect(kb.document(work).blocks.map((b) => b.text)).toEqual([
			"Receipt",
			"Paid by card.",
		]);
		expect(kb.document(personal).history.map((step) => step.note)).toContain(
			"1 page waits for an agent, which this local-only space does not allow",
		);

		kb.updateSpace("personal", { privacy: "agents" });
		await kb.idle();
		expect(kb.document(personal).document.waitingOcr).toBe(0);
		expect(kb.spaces().find((space) => space.id === "personal")?.privacy).toBe(
			"agents",
		);
		kb.close();
	});

	it("hands a local-only space's scans to a model server only while it may read private spaces", async () => {
		const model = fakeAgent();
		const kb = open(fakeModels(), model, {
			servers: [{ id: "home", name: "Home", private: false }],
		});
		const png = await createCanvas(40, 20).encode("png");
		kb.updateSpace("personal", { ocr: SERVER });
		const scan = kb.ingestBytes("personal", "scan.png", png);
		await kb.idle();
		expect(model.calls).toEqual([]);
		expect(kb.document(scan).history.map((step) => step.note)).toContain(
			"1 page waits for Home, which this local-only space does not allow",
		);

		kb.setServers([{ id: "home", name: "Home", private: true }]);
		await kb.idle();
		expect(model.calls).toEqual(["personal:server:page"]);
		expect(kb.document(scan).document.waitingOcr).toBe(0);
		kb.close();
	});

	it("reads a space's scans with the engine picked for default, and the built-in model again once that is unpicked", async () => {
		const model = fakeAgent();
		const kb = open(fakeModels(), model, {
			servers: [{ id: "home", name: "Home", private: true }],
		});
		kb.setEngineDefault("ocr", SERVER);
		expect(kb.engineDefaults()).toEqual({ ocr: SERVER, text: null });
		const png = await createCanvas(40, 20).encode("png");
		const scan = kb.ingestBytes("personal", "scan.png", png);
		await kb.idle();
		expect(model.calls).toEqual(["personal:server:page"]);
		expect(kb.document(scan).document.waitingOcr).toBe(0);

		kb.setEngineDefault("ocr", null);
		expect(kb.engineDefaults()).toEqual({ ocr: null, text: null });
		kb.close();
	});

	it("suggests new tags only where the space asks, shows those suggested for three documents, and accepting tags only those", async () => {
		const models = fakeModels();
		models.on.add("fake-text");
		let suggested = ["Receipts", "Cards"];
		const kb = open(models, {
			complete: async () =>
				JSON.stringify({
					title: "Pay",
					summary: "Pay.",
					language: "en",
					tags: ["Receipts"],
					suggested,
				}),
		});
		kb.updateSpace("work", { summary: AGENT });
		const quiet = kb.ingestText("work", "Quiet", "Paid in cash.");
		await kb.idle();
		expect(kb.document(quiet).document.suggestedTags).toEqual([]);

		kb.updateSpace("work", { suggestTags: true });
		const first = kb.ingestText("work", "One", "Paid at the desk.");
		const second = kb.ingestText("work", "Two", "Paid by card.");
		await kb.idle();
		suggested = ["Receipts"];
		const third = kb.ingestText("work", "Three", "Paid by phone.");
		await kb.idle();
		expect(kb.suggestions("work")).toEqual([
			{ value: "Receipts", documents: 3 },
		]);
		suggested = ["Receipts", "Cards"];
		kb.retryDocuments({ ids: [third] });
		await kb.idle();
		expect(kb.suggestions("work")).toEqual([
			{ value: "Cards", documents: 3 },
			{ value: "Receipts", documents: 3 },
		]);

		kb.acceptSuggestions("work", ["Receipts"]);
		kb.dismissSuggestions("work", ["Cards"]);
		expect(kb.suggestions("work")).toEqual([]);
		expect(kb.document(first).document.tags).toEqual([
			{ name: "Receipts", origin: "model" },
		]);
		expect(kb.document(quiet).document.tags).toEqual([]);

		kb.retryDocuments({ ids: [second, quiet] });
		await kb.idle();
		expect(kb.document(second).document).toMatchObject({
			tags: [{ name: "Receipts", origin: "model" }],
			suggestedTags: [],
		});
		expect(kb.document(quiet).document.tags).toEqual([
			{ name: "Receipts", origin: "model" },
		]);
		kb.close();
	});

	it("keeps the user's tags over the model's, and lets the model pick its own anew", async () => {
		const models = fakeModels();
		models.on.add("fake-text");
		const kb = open(models, {
			complete: async () =>
				'{"title": "Pay", "summary": "Pay.", "language": "en", "tags": ["Receipts"], "suggested": []}',
		});
		const receipts = kb.ingestText("work", "Receipts", "A list of receipts.");
		await kb.idle();
		kb.updateDocument({ id: receipts, tags: ["Receipts"] });
		kb.updateSpace("work", { summary: AGENT });
		const id = kb.ingestText("work", "One", "Paid at the desk.");
		await kb.idle();
		expect(kb.tagDocuments({ ids: [id] }, "Mine", true)).toBe(1);
		expect(kb.document(id).document.tags).toEqual([
			{ name: "Mine", origin: "user" },
			{ name: "Receipts", origin: "model" },
		]);
		kb.updateDocument({ id: receipts, tags: [] });
		kb.resetTags("work");
		await kb.idle();
		expect(kb.document(id).document.tags).toEqual([
			{ name: "Mine", origin: "user" },
		]);
		kb.close();
	});

	it("makes, renames and deletes a space of the user's own, with its documents, but not one yaa keeps", async () => {
		const kb = open(fakeModels(), fakeAgent(), {
			spaces: [
				{ id: "project:p1", kind: "project", name: "p1", privacy: "agents" },
			],
		});
		const made = kb.createSpace({
			name: "Company",
			icon: "building-2",
			privacy: "agents",
		});
		expect(made).toMatchObject({
			kind: "user",
			name: "Company",
			icon: "building-2",
		});
		expect(kb.spaces().map((space) => space.name)).toEqual([
			"Personal",
			"Work",
			"Company",
			"p1",
		]);
		kb.updateSpace(made.id, { name: "Acme" });
		kb.ingestText(made.id, "Policy", "Deploys need a review.");
		await kb.idle();
		expect(() => kb.updateSpace("project:p1", { name: "Other" })).toThrow();
		expect(() => kb.deleteSpace("project:p1")).toThrow();
		kb.deleteSpace(made.id);
		expect(kb.spaces().map((space) => space.name)).not.toContain("Acme");
		expect((await kb.search({ query: "review" })).passages).toEqual([]);
		kb.close();
	});

	it("forgets documents added by hand after the space's expiry, but keeps those a folder keeps", async () => {
		const kb = open();
		const folder = join(dir, "docs");
		mkdirSync(folder);
		writeFileSync(join(folder, "kept.txt"), "Kept by the folder.");
		await kb.addSource(
			{ kind: "folder", ref: folder },
			"docs",
			"work",
			"watch",
			everything,
		);
		const note = kb.ingestText("work", "Scratch", "A note for this week.");
		await kb.idle();
		at += 10 * DAY;
		kb.updateSpace("work", { expiryDays: 30 });
		expect(kb.documents("work", {}, 0, 10).total).toBe(2);
		at += 30 * DAY;
		kb.updateSpace("work", { expiryDays: 30 });
		expect(
			kb.documents("work", {}, 0, 10).documents.map((d) => d.title),
		).toEqual(["Kept by the folder."]);
		expect(() => kb.document(note)).toThrow();
		await kb.idle();
		kb.close();
	});

	it("filters by source, lists a document's passages with their vectors, and says where each hit ranked", async () => {
		const models = fakeModels();
		const kb = open(models);
		const folder = join(dir, "docs");
		mkdirSync(folder);
		writeFileSync(join(folder, "a.txt"), "Deploy rules\n\nDeploy from main.");
		const source = await kb.addSource(
			{ kind: "folder", ref: folder },
			"docs",
			"work",
			"once",
			everything,
		);
		kb.ingestText("work", "Deploy by hand", "Deploy on Friday.");
		await kb.idle();
		expect(
			kb.documents("work", { sources: [source.id] }, 0, 10).documents,
		).toHaveLength(1);
		expect(kb.facets(["work"]).sources).toEqual([
			{ value: source.id, documents: 1 },
		]);
		const hits = (await kb.search({ query: "deploy" })).passages;
		expect(hits.map((hit) => hit.ranks)).toEqual([
			{ keyword: 1, vector: null },
			{ keyword: 2, vector: null },
		]);

		const id = hits[0]?.document.id ?? 0;
		expect(kb.chunks(id).map((chunk) => chunk.embedded)).toEqual([false]);
		kb.downloadModel("fake");
		await new Promise((resolve) => setImmediate(resolve));
		await kb.idle();
		const [chunk] = kb.chunks(id);
		expect(chunk).toMatchObject({ ord: 0, embedded: true });
		expect(chunk?.context).toContain(hits[0]?.document.title);
		const [ranked] = (await kb.search({ query: "deploy" })).passages;
		expect(ranked?.ranks.vector).not.toBeNull();
		kb.close();
	});

	it("keeps a source's items as documents, runs again only what changed, and says when it synced", async () => {
		let issues = [
			{
				key: "1",
				title: "#1 Login fails",
				text: "# #1 Login fails\n\nThe login page fails.",
				changedAt: 10,
			},
			{
				key: "2",
				title: "#2 Slow search",
				text: "# #2 Slow search\n\nSearch takes long.",
				changedAt: 20,
			},
		];
		const asked: (string | null)[] = [];
		const synced: number[] = [];
		const ingested: string[] = [];
		const fetch = async (
			target: SourceTarget,
			cursor: string | null,
		): Promise<SourcePage> => {
			expect(target).toEqual({ kind: "issues", ref: "p1" });
			asked.push(cursor);
			const changed = issues.filter(
				({ changedAt }) => cursor === null || changedAt >= Number(cursor),
			);
			return {
				items: changed.map(({ key, title, text, changedAt }) => ({
					key,
					title,
					url: `https://example.test/issues/${key}`,
					author: "ann",
					date: 5,
					changedAt,
					tags: ["bug"],
					details: [["State", "open"]],
					content: { type: "markdown", text },
				})),
				cursor: String(Math.max(...issues.map(({ changedAt }) => changedAt))),
				more: false,
			};
		};
		const kb = open(fakeModels(), fakeAgent(), {
			fetch,
			onSynced: (_source, queued) => synced.push(queued),
			onIngested: ({ title }) => ingested.push(title),
		});
		const source = await kb.addSource(
			{ kind: "issues", ref: "p1" },
			"Issues of p1",
			"work",
			"watch",
			everything,
		);
		await kb.idle();
		expect(source).toMatchObject({
			kind: "issues",
			ref: "p1",
			name: "Issues of p1",
			documents: 2,
			error: null,
		});
		const [first] = kb
			.documents("work", {}, 0, 10)
			.documents.filter((d) => d.title === "#1 Login fails");
		expect(first).toMatchObject({
			kind: "issue",
			author: "ann",
			date: 5,
			tags: [{ name: "bug", origin: "source" }],
			details: [["State", "open"]],
			sourceUri: "https://example.test/issues/1",
		});
		expect(ingested.sort()).toEqual(["#1 Login fails", "#2 Slow search"]);

		issues = [
			...issues,
			{
				key: "1",
				title: "#1 Login fails on Safari",
				text: "# #1 Login fails\n\nOnly on Safari.",
				changedAt: 30,
			},
		].filter(
			(issue, index, all) =>
				all.findLastIndex((other) => other.key === issue.key) === index,
		);
		expect(await kb.syncSource(source.id)).toBe(1);
		expect(asked).toEqual([null, "20"]);
		expect(synced).toEqual([2, 1]);
		await kb.idle();
		expect(kb.document(first?.id ?? 0).document.title).toBe(
			"#1 Login fails on Safari",
		);
		expect((await kb.search({ query: "safari" })).passages).toHaveLength(1);
		kb.close();
	});

	it("opens an item's web page, a folder's file where it is, and else a copy of the original under its name", async () => {
		const kb = open();
		const note = kb.ingestText("work", "Plan: Q3/Q4", "The plan.");
		const file = join(dir, "kept.md");
		writeFileSync(file, "# Kept");
		const [kept] = await kb.ingestFiles("work", [file]);
		await kb.idle();
		const copy = kb.original(note);
		expect(copy.url).toBeNull();
		expect(copy.path?.endsWith("Plan- Q3-Q4.txt")).toBe(true);
		expect(readFileSync(copy.path ?? "", "utf8")).toBe("The plan.");
		expect(kb.original(kept ?? 0)).toEqual({ url: null, path: file });
		kb.close();
	});

	it("groups queued documents in batches, pauses between jobs, and says how far each got", async () => {
		const kb = open();
		kb.pause(true);
		const first = kb.ingestText("work", "One", "First note.");
		kb.ingestText("work", "Two", "Second note.");
		kb.ingestText("personal", "Mine", "A note of mine.");
		await kb.idle();
		const paused = kb.activity();
		expect(paused).toMatchObject({ paused: true, leftMs: null });
		expect(
			paused.batches.map(({ label, space, total, left }) => ({
				label,
				space,
				total,
				left,
			})),
		).toEqual([
			{ label: "Added by hand", space: "personal", total: 1, left: 1 },
			{ label: "Added by hand", space: "work", total: 2, left: 2 },
		]);
		expect(paused.jobs.map((job) => [job.title, job.state])).toEqual([
			["One", "queued"],
			["Two", "queued"],
			["Mine", "queued"],
		]);
		kb.retryDocuments({ ids: [first] });
		expect(kb.activity().batches.map((batch) => batch.label)).toContain(
			"Tried again",
		);

		kb.pause(false);
		await kb.idle();
		const done = kb.activity();
		expect(done).toMatchObject({ paused: false, jobs: [] });
		expect(done.leftMs).toBe(0);
		expect(done.batches.every((batch) => batch.left === 0)).toBe(true);
		kb.close();
	});

	it("reads a source again with a new filter, and stops following it keeping or removing its documents, but those the user retitled", async () => {
		const filters: unknown[] = [];
		const kb = open(fakeModels(), fakeAgent(), {
			fetch: async (_target, _cursor, filter) => {
				filters.push(filter);
				return {
					items: ["1", "2"].map((key) => ({
						key,
						title: `#${key}`,
						url: null,
						author: null,
						date: null,
						changedAt: 1,
						tags: [],
						details: [],
						content: { type: "markdown", text: `Issue ${key}` },
					})),
					cursor: "end",
					more: false,
				};
			},
		});
		const open1 = { ...everything, states: ["open" as const] };
		const source = await kb.addSource(
			{ kind: "issues", ref: "p1" },
			"Issues",
			"work",
			"once",
			open1,
		);
		await kb.idle();
		expect(kb.sources()[0]?.filter).toEqual(open1);
		await kb.updateSource(source.id, everything);
		expect(filters).toEqual([open1, everything]);
		const [named] = kb.documents("work", {}, 0, 10).documents;
		kb.updateDocument({ id: named?.id ?? 0, title: "Mine now" });
		expect(kb.removeSource(source.id, false)).toBe(1);
		const left = kb.documents("work", {}, 0, 10).documents;
		expect(left.map((d) => [d.title, d.source])).toEqual([["Mine now", null]]);
		kb.close();
	});

	it("says why a source failed, and keeps the error until a sync works", async () => {
		let fail = true;
		const kb = open(fakeModels(), fakeAgent(), {
			fetch: async () => {
				if (fail) throw new Error("Signed out");
				return { items: [], cursor: null, more: false };
			},
		});
		await expect(
			kb.addSource(
				{ kind: "requests", ref: "p1" },
				"PRs",
				"work",
				"once",
				everything,
			),
		).rejects.toThrow("Signed out");
		const [source] = kb.sources();
		expect(source?.error).toBe("Signed out");
		fail = false;
		await kb.syncSource(source?.id ?? 0);
		expect(kb.sources()[0]?.error).toBeNull();
		await kb.idle();
		kb.close();
	});

	it("reads a format a plugin's extractor reads, and an image with a plugin's OCR engine where the space allows it", async () => {
		const extracted: string[] = [];
		const read: string[] = [];
		const kb = open(fakeModels(), fakeAgent(), {
			contributions: {
				extractors: [{ id: "csv.read", title: "CSV", extensions: [".csv"] }],
				ocrEngines: [{ id: "cloud.ocr", title: "Cloud OCR", local: false }],
				sources: [],
			},
			plugins: {
				extract: async (extractor, name) => {
					extracted.push(`${extractor}:${name}`);
					return {
						blocks: [
							{ type: "table", text: "| a | b |", level: 0, page: null },
						],
						title: "Prices",
						pages: null,
						author: null,
						date: null,
					};
				},
				ocr: async (engine, space) => {
					read.push(`${engine}:${space}`);
					return "# Receipt\n\nPaid.";
				},
			},
		});
		const table = kb.ingestBytes(
			"work",
			"prices.csv",
			new TextEncoder().encode("a,b"),
		);
		expect(() =>
			kb.ingestBytes("work", "notes.xyz", new TextEncoder().encode("?")),
		).toThrow("Nothing reads notes.xyz");
		const png = await createCanvas(40, 20).encode("png");
		for (const space of ["work", "personal"]) {
			kb.updateSpace(space, { ocr: "cloud.ocr" });
		}
		const work = kb.ingestBytes("work", "scan.png", png);
		const personal = kb.ingestBytes("personal", "scan.png", png);
		await kb.idle();
		expect(extracted).toEqual(["csv.read:prices.csv"]);
		expect(kb.document(table).document).toMatchObject({
			kind: "file",
			title: "Prices",
		});
		expect(read).toEqual(["cloud.ocr:work"]);
		expect(kb.document(work).blocks.map((b) => b.text)).toEqual([
			"Receipt",
			"Paid.",
		]);
		expect(kb.document(personal).history.map((step) => step.note)).toContain(
			"1 page waits for Cloud OCR, which runs outside this machine, which this local-only space does not allow",
		);
		kb.close();
	});

	it("lets a plugin use a space once the user allows it, and keeps a refusal", async () => {
		const answered: string[] = [];
		const kb = open(fakeModels(), fakeAgent(), {
			onAccessAnswered: ({ plugin, space, granted }) =>
				answered.push(`${plugin}:${space}:${granted}`),
		});
		expect(
			kb.requestAccess("wiki", ["work", "personal"], "read", "To link pages"),
		).toEqual({
			granted: [],
			waiting: ["work", "personal"],
			refused: [],
		});
		expect(
			kb
				.accessRequests()
				.map((r) => `${r.space}:${r.state}`)
				.sort(),
		).toEqual(["personal:waiting", "work:waiting"]);
		kb.answerAccess("wiki", "work", true);
		kb.answerAccess("wiki", "personal", false);
		expect(answered).toEqual(["wiki:work:true", "wiki:personal:false"]);
		expect(
			kb.requestAccess("wiki", ["work", "personal"], "read", "Again"),
		).toEqual({
			granted: ["work"],
			waiting: [],
			refused: ["personal"],
		});
		expect(kb.granted("plugin:wiki")).toEqual([
			{ space: "work", rights: "read" },
		]);
		expect(kb.requestAccess("wiki", ["work"], "write", "To add pages")).toEqual(
			{
				granted: [],
				waiting: ["work"],
				refused: [],
			},
		);
		kb.grant("plugin:wiki", "work", undefined);
		expect(kb.granted("plugin:wiki")).toEqual([]);
		await kb.idle();
		kb.close();
	});
});
