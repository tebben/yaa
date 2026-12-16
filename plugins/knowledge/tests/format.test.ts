import { modelChoiceKey } from "@yaa/contracts/settings";
import {
	accessLabel,
	appliesText,
	byteSize,
	defaultName,
	defaultOptions,
	driveFolderItems,
	engineOptions,
	expiryDays,
	expiryValue,
	factFields,
	factFromFields,
	folderName,
	folderSubmitText,
	formattedMarkdown,
	homePath,
	knowledgeLink,
	languageName,
	lastPart,
	leftText,
	NO_SELECTION,
	type Place,
	parseDay,
	parseTags,
	placePath,
	plainMarked,
	rangeBetween,
	segments,
	selectionFilter,
	shortDate,
	shortTime,
	shown,
	sourceCell,
	sourceLabel,
	sourceReads,
	spacePlace,
	stageStep,
	startFilter,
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

const ENGINES = [
	{ id: "tess", title: "Tesseract", local: true },
	{ id: "cloud", title: "Cloud OCR", local: false },
];

const CHOICES = [
	{
		choice: { provider: "claude", model: "sonnet" },
		group: "Claude Code",
		label: "Sonnet",
		private: false,
	},
	{
		choice: { server: "home", model: "llava" },
		group: "Ollama",
		label: "llava",
		private: true,
	},
];

// An option as the select shows it, its group first.
const asSelected = (option: { group?: string; label: string }) =>
	option.group === undefined
		? option.label
		: `${option.group} · ${option.label}`;

describe("engineOptions", () => {
	it("names what the default stands for, offers each downloaded model, then the agents' and servers' models", () => {
		const model = {
			id: "lighton",
			name: "LightOnOCR-2-1B",
			purpose: "ocr" as const,
			bytes: 1,
			received: 0,
			error: null,
		};
		expect(
			engineOptions(
				[{ ...model, state: "ready" }],
				"ocr",
				true,
				[],
				CHOICES,
				null,
				"default",
			).map(asSelected),
		).toEqual([
			"Default: LightOnOCR-2-1B",
			"Off",
			"LightOnOCR-2-1B",
			"Claude Code · Sonnet",
			"Ollama · llava",
		]);
		expect(
			engineOptions(
				[{ ...model, state: "absent" }],
				"text",
				false,
				ENGINES,
				CHOICES,
				null,
				"off",
			).map(asSelected),
		).toEqual([
			"Default: none downloaded",
			"Off: rules only",
			"Claude Code · Sonnet: not while local only",
			"Ollama · llava",
		]);
	});

	it("lists the chosen model by name before the models are checked", () => {
		const chosen = modelChoiceKey({ server: "home", model: "llava" });
		expect(
			engineOptions([], "text", true, [], [], null, chosen).at(-1),
		).toEqual({
			value: chosen,
			label: "llava",
		});
	});
});

describe("the default engine", () => {
	const lighton = {
		id: "lighton",
		name: "LightOnOCR-2-1B",
		purpose: "ocr" as const,
		bytes: 1,
		received: 0,
		state: "absent" as const,
		error: null,
	};

	it("offers the built-in model, then what may read private spaces, then the rest under one heading", () => {
		expect(
			defaultOptions(lighton, ENGINES, CHOICES).map((o) => [o.group, o.label]),
		).toEqual([
			["Built in", "LightOnOCR-2-1B"],
			["Plugins", "Tesseract"],
			["Ollama", "llava"],
			["Off for private spaces", "Cloud OCR"],
			["Off for private spaces", "Claude Code · Sonnet"],
		]);
	});

	it("names what default stands for in each space's select", () => {
		const picked = modelChoiceKey({ server: "home", model: "llava" });
		expect(
			engineOptions([lighton], "ocr", true, [], CHOICES, picked, "default")[0]
				?.label,
		).toBe("Default: Ollama · llava");
		expect(defaultName(lighton, null, [lighton], [], CHOICES)).toBe(
			"LightOnOCR-2-1B",
		);
		expect(defaultName(lighton, picked, [lighton], [], CHOICES)).toBe(
			"Ollama · llava",
		);
	});
});

describe("engineOptions with plugins' OCR engines", () => {
	it("offers them for scans, and says when one may not read a local-only space", () => {
		expect(
			engineOptions([], "ocr", false, ENGINES, [], null, "off").map(
				(o) => o.label,
			),
		).toEqual([
			"Default: none downloaded",
			"Off",
			"Tesseract",
			"Cloud OCR: not while local only",
		]);
	});
});

describe("selectionFilter", () => {
	it("sends only what narrows", () => {
		expect(selectionFilter(NO_SELECTION)).toEqual({});
		expect(
			selectionFilter({
				...NO_SELECTION,
				tags: ["deploy"],
				statuses: ["failed"],
			}),
		).toEqual({ tags: ["deploy"], statuses: ["failed"] });
		expect(selectionFilter({ ...NO_SELECTION, sources: [3] })).toEqual({
			sources: [3],
		});
		expect(toggled(toggled(["a"], "b"), "a")).toEqual(["b"]);
	});
});

describe("expiry", () => {
	it("reads the expiry choice", () => {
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
	it("reads a link to a document, at a page or its original, a space's fact, or a search", () => {
		expect(knowledgeLink("document/12")).toEqual({
			kind: "document",
			document: 12,
			page: null,
		});
		expect(knowledgeLink("document/12/page/7")).toEqual({
			kind: "document",
			document: 12,
			page: 7,
		});
		expect(knowledgeLink("document/12/original")).toEqual({
			kind: "original",
			document: 12,
		});
		expect(knowledgeLink("space/work/facts/3")).toEqual({
			kind: "place",
			place: { ...spacePlace("work", { kind: "facts" }), fact: 3 },
		});
		expect(knowledgeLink("search/deploy%20rules")).toEqual({
			kind: "place",
			place: { kind: "search", query: "deploy rules", shown: null },
		});
		expect(knowledgeLink("document/x")).toBeUndefined();
		expect(knowledgeLink("space/a/nowhere")).toBeUndefined();
		expect(knowledgeLink("run/1")).toBeUndefined();
	});

	it("reads back the path of every place the section shows", () => {
		const places: Place[] = [
			{ kind: "search", query: "", shown: null },
			{ kind: "search", query: "roll back", shown: shown(4, 2) },
			{ kind: "inbox" },
			{ kind: "activity" },
			{ kind: "models" },
			spacePlace("project:a/b"),
			spacePlace("work", { kind: "source", source: 3 }),
			spacePlace("work", { kind: "uploads" }),
			{ ...spacePlace("work", { kind: "facts" }), fact: "new" },
			{
				...spacePlace("work"),
				query: "deploy",
				shown: { document: 7, page: 3, details: true, reading: true },
			},
			{ kind: "settings", space: "work" },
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

describe("accessLabel", () => {
	it("says Private, only you, or who reads a shared space", () => {
		const space = {
			kind: "project" as const,
			name: "yaa",
			privacy: "agents" as const,
		};
		const reader = (kind: "project" | "bot" | "client", name: string) => ({
			principal: `${kind}:${name}`,
			kind,
			name,
			granted: true,
		});
		expect(accessLabel({ ...space, privacy: "local" }, [])).toBe("Private");
		expect(accessLabel({ ...space, kind: "user" }, [])).toBe("Only you");
		expect(
			accessLabel(space, [
				reader("project", "notes-api"),
				reader("bot", "Helper"),
				reader("client", ""),
			]),
		).toBe("yaa, notes-api agents, Helper bot, other apps");
	});
});

describe("folder sources", () => {
	const scan = {
		files: 5,
		extensions: { ".md": 5 },
		skipped: [],
		waiting: ["2026-12-15.md"],
	};
	const filter = startFilter("folder");
	const drive = {
		kind: "files" as const,
		ref: "proton-drive:/my-files/inbox/memory",
		name: "/my-files/inbox/memory",
		mode: "watch" as const,
		filter: {
			...filter,
			afterIngest: {
				action: "move" as const,
				to: "/my-files/inbox/memory-done",
			},
		},
	};

	it("names a drive's folder by its path, its connector by its title, and what happens after ingest", () => {
		expect(folderName(drive)).toBe("memory");
		expect(folderName({ kind: "folder", ref: "/home/me/notes/" })).toBe(
			"notes",
		);
		expect(sourceLabel(drive)).toBe("/my-files/inbox/memory");
		expect(
			sourceReads(drive, [{ id: "proton-drive", title: "Proton Drive" }]),
		).toBe("Proton Drive · sync · moves to /my-files/inbox/memory-done");
		expect(
			sourceReads(
				{
					...drive,
					kind: "folder",
					ref: "/tmp/in",
					filter: { ...filter, afterIngest: { action: "trash" } },
				},
				[],
			),
		).toBe("Folder · sync · trashes after ingest");
		expect(sourceCell({ sourceUri: "files:proton-drive/a~b" }, drive)).toBe(
			"memory",
		);
	});

	it("says what the folder sheet adds and moves, the files that wait left out, and asks again before trashing", () => {
		const text = (
			after: "keep" | "move" | "trash",
			armed = false,
			editing = false,
		) => folderSubmitText({ scan, after, armed, editing });
		expect(text("keep")).toBe("Add 5 files");
		expect(text("move")).toBe("Add and move 4 files");
		expect(text("trash")).toBe("Add and trash 4 files");
		expect(text("trash", true)).toBe("Press again to trash 4 files");
		expect(text("move", false, true)).toBe("Save");
		const waiting = { ...scan, files: 1, waiting: ["a.md"] };
		expect(
			folderSubmitText({
				scan: waiting,
				after: "trash",
				armed: false,
				editing: false,
			}),
		).toBe("Add folder");
		expect(
			folderSubmitText({
				scan: waiting,
				after: "trash",
				armed: true,
				editing: false,
			}),
		).toBe("Press again to add");
		expect(
			folderSubmitText({
				scan: undefined,
				after: "keep",
				armed: false,
				editing: false,
			}),
		).toBe("Add files");
	});

	it("lists drive folders that start with what was typed first", () => {
		const folders = [
			"/my-files",
			"/my-files/inbox",
			"/my-files/inbox/memory",
			"/my-files/notes/inbox",
		];
		expect(driveFolderItems(folders, "/my-files/inbox/")).toEqual([
			"/my-files/inbox/memory",
		]);
		expect(driveFolderItems(folders, "INBOX")).toEqual([
			"/my-files/inbox",
			"/my-files/inbox/memory",
			"/my-files/notes/inbox",
		]);
	});

	it("shows a note without its front matter, its wikilinks as text", () => {
		expect(
			formattedMarkdown(
				"---\nplace: Utrecht\n---\nLunch with [[Anna Smit|Anna]] at [[Café]]",
			),
		).toBe("Lunch with Anna at Café");
	});
});
