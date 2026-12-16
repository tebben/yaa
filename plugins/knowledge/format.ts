import { parseFolderRef } from "@yaa/contracts/files";
import {
	type AppliesTo,
	type DocumentFilter,
	type DocumentKind,
	type DocumentStatus,
	FACT_MAX_LENGTH,
	type Fact,
	type FactInput,
	type FolderScan,
	type GrantableReader,
	type KbContributions,
	type KbDocument,
	type KbRights,
	type KbSource,
	type Marked,
	type ModelState,
	plainWikilinks,
	type SourceFilter,
	type Space,
	type TagOrigin,
} from "@yaa/contracts/kb";
import {
	type ModelChoice,
	modelChoiceKey,
	modelChoiceOfKey,
} from "@yaa/contracts/settings";

const INLINE_MARKUP = /\*\*|__|`/g;

const languages = new Intl.DisplayNames(["en"], { type: "language" });

export type Segment = { text: string; marked: boolean };

// A marked text as runs to draw, the matched ones lit.
export const segments = ({ text, marks }: Marked): Segment[] => {
	const out: Segment[] = [];
	let at = 0;
	for (const [from, to] of [...marks].sort((a, b) => a[0] - b[0])) {
		if (from < at) continue;
		if (from > at) out.push({ text: text.slice(at, from), marked: false });
		out.push({ text: text.slice(from, to), marked: true });
		at = to;
	}
	if (at < text.length) out.push({ text: text.slice(at), marked: false });
	return out;
};

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

// A document's date as a result shows it: the day this year, the month
// before.
export const shortDate = (at: number | null, now: number): string => {
	if (at === null) return "";
	const date = new Date(at);
	const month = MONTHS[date.getMonth()] ?? "";
	return date.getFullYear() === new Date(now).getFullYear()
		? `${month} ${date.getDate()}`
		: `${month} ${date.getFullYear()}`;
};

// A time today as hours and minutes, else its short date.
export const shortTime = (at: number, now: number): string => {
	const date = new Date(at);
	return date.toDateString() === new Date(now).toDateString()
		? `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
		: shortDate(at, now);
};

export const dayText = (at: number | null): string =>
	at === null ? "" : new Date(at).toISOString().slice(0, 10);

// Tags typed as one line, split at commas and spaces, without repeats.
export const parseTags = (text: string): string[] => [
	...new Set(
		text
			.split(/[\s,]+/)
			.map((tag) => tag.replace(/^#/, "").trim())
			.filter((tag) => tag !== ""),
	),
];

// What a fact applies to, in a few words, its projects by name.
export const appliesText = (
	{ projects, paths, keywords }: AppliesTo,
	projectName: (id: string) => string,
): string => {
	const parts = [...projects.map(projectName), ...paths, ...keywords];
	return parts.length === 0 ? "all chats in its space" : parts.join(", ");
};

export const factFields = (
	fact: Fact | undefined,
	space: string,
): FactFields => ({
	space: fact?.space ?? space,
	title: fact?.title ?? "",
	body: fact?.body ?? "",
	tags: fact?.tags.join(", ") ?? "",
	projects: fact?.appliesTo.projects ?? [],
	paths: fact?.appliesTo.paths.join(", ") ?? "",
	keywords: fact?.appliesTo.keywords.join(", ") ?? "",
	reviewAt: dayText(fact?.reviewAt ?? null),
});

// The fields as a fact to save, or what is wrong with them.
export const factFromFields = (
	fields: FactFields,
): { fact: FactInput } | { problem: string } => {
	const title = fields.title.trim();
	if (title === "") return { problem: "A fact needs a title." };
	if (fields.body.length > FACT_MAX_LENGTH)
		return { problem: `A fact holds at most ${FACT_MAX_LENGTH} characters.` };
	const reviewAt = parseDay(fields.reviewAt);
	if (reviewAt === undefined)
		return { problem: "Write the review date as yyyy-mm-dd." };
	return {
		fact: {
			space: fields.space,
			title,
			body: fields.body.trim(),
			tags: parseTags(fields.tags),
			appliesTo: {
				projects: [...fields.projects],
				paths: splitList(fields.paths),
				keywords: splitList(fields.keywords),
			},
			reviewAt,
		},
	};
};

// A path with the home folder as ~, as a person reads it.
export const homePath = (path: string): string =>
	path.replace(/^\/home\/[^/]+|^\/Users\/[^/]+|^[A-Z]:\\Users\\[^\\]+/, "~");

// The last part of a path: a folder's or a file's own name.
export const lastPart = (path: string): string =>
	path
		.replace(/[/\\]+$/, "")
		.split(/[/\\]/)
		.at(-1) ?? path;

// A marked Markdown text without its inline markup (bold and code marks), as
// a result's body reads, its marks moved to match.
export const plainMarked = ({ text, marks }: Marked): Marked => {
	const removed: number[] = [];
	for (const match of text.matchAll(INLINE_MARKUP)) {
		for (let at = 0; at < match[0].length; at += 1)
			removed.push(match.index + at);
	}
	const shift = (at: number) => removed.filter((gone) => gone < at).length;
	return {
		text: text.replace(INLINE_MARKUP, ""),
		marks: marks.map(([from, to]) => [from - shift(from), to - shift(to)]),
	};
};

// A table block's text as rows of cells: one row a line, cells split at " | ".
export const tableCells = (text: string): string[][] =>
	text.split("\n").map((row) => row.split(" | ").map((cell) => cell.trim()));

// What a model of each purpose is offered as, and what it does once on.
const MODEL_COPY = {
	embedding: {
		title: "Search by meaning",
		offer:
			"Finds passages that say what you mean in other words, in English, Dutch, French and more. Nothing you search or add leaves this computer.",
		on: "On: search ranks passages by meaning and by keywords. New documents are embedded in the background.",
	},
	ocr: {
		title: "Read scans and photos",
		offer:
			"Reads scanned PDF pages and images into text you can search, in English, Dutch, French and more. Nothing leaves this computer.",
		on: "On: scanned pages and images are read as they come in, one page at a time.",
	},
	text: {
		title: "Summarise documents",
		offer:
			"Writes a title and a one-line summary for each document and tells its language, in most languages. Without it, simple rules do this. Nothing leaves this computer.",
		on: "On: each document is summarised as it comes in; the ones you had are done in the background.",
	},
	rerank: {
		title: "Sharper result order",
		offer:
			"Reads the top 40 passages of a search against your query and puts the best answers first, in English, Dutch, French and more. Nothing leaves this computer.",
		on: "On: the top passages of each search are put in order by how well they answer it.",
	},
} satisfies Record<ModelState["purpose"], unknown>;

// A space's choices for what reads its scans or summarises it: the default,
// which names the downloaded model it stands for, off, each downloaded model
// by name, for scans the plugins' engines, then the agents' and model
// servers' models under their names. One that may not read a local-only space says so there. The
// chosen value is listed even while the list lacks it, as before the models
// are checked.
// An agent's or a model server's model, as the section lists them
// (the plugin API's ModelOption).
type EngineModel = {
	readonly choice: ModelChoice;
	readonly group: string;
	readonly label: string;
	readonly private: boolean;
};

// The name of the engine a choice other than "default" and "off" names,
// as the selects list it.
const engineName = (
	engine: string,
	models: readonly ModelState[],
	plugins: KbContributions["ocrEngines"],
	choices: readonly EngineModel[],
): string =>
	models.find(({ id }) => id === engine)?.name ??
	plugins.find(({ id }) => id === engine)?.title ??
	choices
		.filter(({ choice }) => modelChoiceKey(choice) === engine)
		.map(({ group, label }) => `${group} · ${label}`)[0] ??
	modelChoiceOfKey(engine)?.model ??
	engine;

export const engineOptions = (
	models: readonly ModelState[],
	purpose: "ocr" | "text",
	agents: boolean,
	plugins: KbContributions["ocrEngines"],
	choices: readonly EngineModel[],
	picked: string | null,
	chosen: string,
) => {
	const ready = models.filter(
		(model) => model.purpose === purpose && model.state === "ready",
	);
	const first = ready[0];
	const options = [
		{
			value: "default",
			label:
				picked !== null
					? `Default: ${engineName(picked, models, plugins, choices)}`
					: first === undefined
						? "Default: none downloaded"
						: `Default: ${first.name}`,
		},
		{ value: "off", label: purpose === "ocr" ? "Off" : "Off: rules only" },
		...ready.map((model) => ({ value: model.id, label: model.name })),
		// Plugins' engines read scans only.
		...(purpose === "ocr" ? plugins : []).map((engine) => ({
			value: engine.id,
			label:
				engine.local || agents
					? engine.title
					: `${engine.title}: not while local only`,
		})),
		...choices.map(({ choice, group, label, private: local }) => ({
			value: modelChoiceKey(choice),
			group,
			label: local || agents ? label : `${label}: not while local only`,
		})),
	];
	return options.some(({ value }) => value === chosen)
		? options
		: [
				...options,
				{ value: chosen, label: modelChoiceOfKey(chosen)?.model ?? chosen },
			];
};

// The value of the built-in model among the default's choices.
export const BUILT_IN = "built-in";

// What "default" may stand for on the Models page: the built-in model, the
// plugins' engines for scans, and the agents' and model servers' models;
// those that may not read a local-only space under their own heading.
export const defaultOptions = (
	model: ModelState,
	plugins: KbContributions["ocrEngines"],
	choices: readonly EngineModel[],
) => {
	const shared = "Off for private spaces";
	const engines = model.purpose === "ocr" ? plugins : [];
	return [
		{
			value: BUILT_IN,
			group: "Built in",
			label: model.name,
		},
		...engines
			.filter(({ local }) => local)
			.map(({ id, title }) => ({ value: id, group: "Plugins", label: title })),
		...choices
			.filter(({ private: local }) => local)
			.map(({ choice, group, label }) => ({
				value: modelChoiceKey(choice),
				group,
				label,
			})),
		...engines
			.filter(({ local }) => !local)
			.map(({ id, title }) => ({ value: id, group: shared, label: title })),
		...choices
			.filter(({ private: local }) => !local)
			.map(({ choice, group, label }) => ({
				value: modelChoiceKey(choice),
				group: shared,
				label: `${group} · ${label}`,
			})),
	];
};

// The name the Models page gives what "default" stands for.
export const defaultName = (
	model: ModelState,
	picked: string | null,
	models: readonly ModelState[],
	plugins: KbContributions["ocrEngines"],
	choices: readonly EngineModel[],
) =>
	picked === null ? model.name : engineName(picked, models, plugins, choices);

// How long a space keeps documents added by hand.
export const EXPIRY_OPTIONS = [
	{ value: "never", label: "Never" },
	{ value: "7", label: "A week" },
	{ value: "30", label: "30 days" },
	{ value: "90", label: "90 days" },
	{ value: "365", label: "A year" },
] as const;

export const expiryValue = (days: number | null): string =>
	days === null ? "never" : String(days);

export const expiryDays = (value: string): number | null =>
	value === "never" ? null : Number(value);

// A language's ISO 639-1 code by its English name.
export const languageName = (code: string): string =>
	languages.of(code) ?? code;

// A pipeline stage as people read it.

// What each stage does, as Activity names it.
const STAGE_WORDS: Readonly<Record<string, string>> = {
	extract: "extract",
	ocr: "read scans",
	enrich: "describe",
	chunk: "split",
	embed: "embed",
};

export const stageWord = (stage: string): string => STAGE_WORDS[stage] ?? stage;

// How far a stage is along the pipeline: those before it are done.
export const stageStep = (stage: string): number =>
	STAGES.findIndex((name) => name === stage);

// About how long what is left takes, as people read it.
export const leftText = (ms: number | null): string => {
	if (ms === null) return "";
	const minutes = Math.round(ms / 60_000);
	if (minutes < 1) return "less than a minute left";
	if (minutes < 60) return `about ${minutes} min left`;
	const hours = Math.round(minutes / 6) / 10;
	return `about ${hours} h left`;
};

const KIND_NAMES: Record<DocumentKind, string> = {
	markdown: "Markdown",
	text: "Text",
	html: "Web page",
	pdf: "PDF",
	image: "Image",
	file: "File",
	issue: "Issue",
	request: "Change request",
	message: "Message",
};

export const kindName = (kind: DocumentKind): string => KIND_NAMES[kind];

// What the user picked to narrow documents, by the table's filter chips.
export type Selection = {
	kinds: DocumentKind[];
	tags: string[];
	sources: number[];
	statuses: DocumentStatus[];
};

export const NO_SELECTION: Selection = {
	kinds: [],
	tags: [],
	sources: [],
	statuses: [],
};

// The filter a selection asks for, leaving out what it does not narrow;
// its lists are copies, so they can be sent.
export const selectionFilter = (selection: Selection): DocumentFilter => ({
	...(selection.kinds.length > 0 ? { kinds: [...selection.kinds] } : {}),
	...(selection.tags.length > 0 ? { tags: [...selection.tags] } : {}),
	...(selection.sources.length > 0 ? { sources: [...selection.sources] } : {}),
	...(selection.statuses.length > 0
		? { statuses: [...selection.statuses] }
		: {}),
});

// A list with the value added, or taken out when it was there.
export const toggled = <T>(list: readonly T[], value: T): T[] =>
	list.includes(value)
		? list.filter((item) => item !== value)
		: [...list, value];

// The ids from one to the other in the list's order, both included; just
// the last when the first is not in the list.
export const rangeBetween = (
	order: readonly number[],
	from: number,
	to: number,
): number[] => {
	const start = order.indexOf(from);
	const end = order.indexOf(to);
	if (end === -1) return [];
	if (start === -1) return [to];
	return order.slice(Math.min(start, end), Math.max(start, end) + 1);
};

// How far back following a source starts, as the follow sheet offers it.
export const SINCE_DAYS = [
	{ value: "30", label: "30 days" },
	{ value: "90", label: "90 days" },
	{ value: "365", label: "A year" },
	{ value: "all", label: "All" },
] as const;

export const sinceDaysValue = (days: number | null): string =>
	days === null ? "all" : String(days);

export const sinceDaysOf = (value: string): number | null =>
	value === "all" ? null : Number(value);

// The first filter the follow sheet offers: open and merged change
// requests, or open issues, of the last 90 days, with their comments.
export const startFilter = (kind: KbSource["kind"]): SourceFilter => ({
	states: kind === "requests" ? ["open", "merged"] : ["open"],
	sinceDays: 90,
	comments: true,
	labelsAsTags: true,
	subfolders: true,
	afterIngest: { action: "keep" },
	unchangedFor: 0,
});

// What a source gives, as the follow sheet counts it: its name before " of ",
// such as "pull requests", else "items".
export const itemNoun = (name: string, kind: KbSource["kind"]): string =>
	kind === "issues" || kind === "requests"
		? (name.split(" of ")[0] ?? name).toLowerCase()
		: "items";

// Where a document's tag came from, in a word.
export const tagOriginName = (origin: TagOrigin): string =>
	({
		source: "its source",
		file: "the file",
		user: "you",
		model: "the model",
		earlier: "before",
	})[origin];

// What a space's list shows: all its documents, those of one source, its
// uploads, or its facts.
export type SpaceView =
	| { kind: "all" }
	| { kind: "source"; source: number }
	| { kind: "uploads" }
	| { kind: "facts" };

// The document open beside a list: on its Details tab or not, in reading
// mode or not, at a page to go to, as a passage cites it.
export type Shown = {
	document: number;
	details: boolean;
	reading: boolean;
	page: number | null;
};

// Where the Knowledge section is (docs/spec/16-knowledge-base.md, Knowledge
// section): a search of every space, a drawer entry, a space's list with
// what it shows beside it, or a space's settings.
export type Place =
	| { kind: "search"; query: string; shown: Shown | null }
	| { kind: "inbox" }
	| { kind: "activity" }
	| { kind: "models" }
	| {
			kind: "space";
			space: string;
			view: SpaceView;
			query: string;
			shown: Shown | null;
			// The fact open beside a space's facts.
			fact: number | "new" | null;
	  }
	| { kind: "settings"; space: string };

export const spacePlace = (
	space: string,
	view: SpaceView = { kind: "all" },
): Extract<Place, { kind: "space" }> => ({
	kind: "space",
	space,
	view,
	query: "",
	shown: null,
	fact: null,
});

export const shown = (document: number, page: number | null = null): Shown => ({
	document,
	details: false,
	reading: false,
	page,
});

const viewPath = (view: SpaceView): string =>
	view.kind === "all"
		? ""
		: view.kind === "source"
			? `/source/${view.source}`
			: `/${view.kind}`;

const shownPath = (open: Shown | null): string =>
	open === null
		? ""
		: `/document/${open.document}${open.page === null ? "" : `/page/${open.page}`}${open.details ? "/details" : ""}${open.reading ? "/reading" : ""}`;

const queryPath = (query: string): string =>
	query === "" ? "" : `/search/${encodeURIComponent(query)}`;

// The path of a place, as yaa links to the section and navigation history
// name it (docs/spec/16-knowledge-base.md, Links).
export const placePath = (place: Place): string => {
	switch (place.kind) {
		case "search":
			return `search${place.query === "" ? "" : `/${encodeURIComponent(place.query)}`}${shownPath(place.shown)}`;
		case "space":
			return `space/${encodeURIComponent(place.space)}${viewPath(place.view)}${
				place.view.kind === "facts" && place.fact !== null
					? `/${place.fact}`
					: ""
			}${queryPath(place.query)}${shownPath(place.shown)}`;
		case "settings":
			return `space/${encodeURIComponent(place.space)}/settings`;
		default:
			return place.kind;
	}
};

// What a path to the Knowledge section shows (docs/spec/16-knowledge-base.md,
// Links): a place, or a document by its id alone, which opens in its space,
// at a page, or with its original in the system's app.
export type KnowledgeLink =
	| { kind: "place"; place: Place }
	| { kind: "document"; document: number; page: number | null }
	| { kind: "original"; document: number };

const whole = (text: string | undefined): number | undefined => {
	const n = Number(text);
	return text !== undefined && text !== "" && Number.isInteger(n) && n >= 0
		? n
		: undefined;
};

// Reads `[search/<query>]` then `[document/<id>[/page/<n>][/details][/reading]]`
// from the parts; undefined when something else is left.
const readRest = (
	parts: readonly string[],
): { query: string; shown: Shown | null } | undefined => {
	let at = 0;
	let query = "";
	if (parts[at] === "search") {
		query = decodeURIComponent(parts[at + 1] ?? "");
		at += 2;
	}
	if (at >= parts.length) return { query, shown: null };
	if (parts[at] !== "document") return undefined;
	const document = whole(parts[at + 1]);
	if (document === undefined) return undefined;
	at += 2;
	let page: number | null = null;
	if (parts[at] === "page") {
		page = whole(parts[at + 1]) ?? null;
		at += 2;
	}
	const details = parts[at] === "details";
	if (details) at += 1;
	const reading = parts[at] === "reading";
	if (reading) at += 1;
	if (at !== parts.length) return undefined;
	return { query, shown: { document, details, reading, page } };
};

const readSpace = (space: string, parts: string[]): Place | undefined => {
	const [first, second] = parts;
	if (first === "settings" && second === undefined)
		return { kind: "settings", space };
	let view: SpaceView = { kind: "all" };
	let rest = parts;
	let fact: number | "new" | null = null;
	if (first === "source") {
		const source = whole(second);
		if (source === undefined) return undefined;
		view = { kind: "source", source };
		rest = parts.slice(2);
	} else if (first === "uploads") {
		view = { kind: "uploads" };
		rest = parts.slice(1);
	} else if (first === "facts") {
		view = { kind: "facts" };
		rest = parts.slice(1);
		const id = second === "new" ? "new" : whole(second);
		if (id !== undefined) {
			fact = id;
			rest = parts.slice(2);
		}
	}
	const found = readRest(rest);
	return found === undefined
		? undefined
		: { kind: "space", space, view, fact, ...found };
};

export const knowledgeLink = (path: string): KnowledgeLink | undefined => {
	const [kind = "", ...parts] = path.split("/");
	if (kind === "inbox" || kind === "activity" || kind === "models") {
		return parts.length === 0 ? { kind: "place", place: { kind } } : undefined;
	}
	if (kind === "search") {
		// search[/<query>][/document/…]
		const found = readRest(
			parts[0] === undefined || parts[0] === "document"
				? parts
				: ["search", ...parts],
		);
		return found === undefined
			? undefined
			: { kind: "place", place: { kind: "search", ...found } };
	}
	if (kind === "space") {
		const [id, ...rest] = parts;
		if (id === undefined || id === "") return undefined;
		const place = readSpace(decodeURIComponent(id), rest);
		return place === undefined ? undefined : { kind: "place", place };
	}
	if (kind === "document") {
		const document = whole(parts[0]);
		if (document === undefined) return undefined;
		if (parts.length === 1) return { kind: "document", document, page: null };
		if (parts[1] === "original" && parts.length === 2)
			return { kind: "original", document };
		const page = whole(parts[2]);
		return parts[1] === "page" && page !== undefined && parts.length === 3
			? { kind: "document", document, page }
			: undefined;
	}
	return undefined;
};

// A source as the drawer and its bar name it: a folder by its path, home
// as ~, a drive's folder by its path there, anything else by its name,
// "Pull requests · tebben/yaa".
export const sourceLabel = (source: Pick<KbSource, "kind" | "ref" | "name">) =>
	source.kind === "folder"
		? homePath(source.ref)
		: source.kind === "files"
			? parseFolderRef(source.ref).folder
			: source.name.replace(" of ", " · ");

// A new folder source's name: the folder's own, local or on a drive.
export const folderName = (target: Pick<KbSource, "kind" | "ref">) =>
	lastPart(
		target.kind === "files" ? parseFolderRef(target.ref).folder : target.ref,
	);

// A Markdown file as its formatted view shows it: without its front
// matter, which Details shows as properties, and with Obsidian's
// `[[Page|label]]` links as their text.
export const formattedMarkdown = (text: string): string =>
	plainWikilinks(text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, ""));

// The most folders the drive folder picker lists.
const DRIVE_FOLDERS_SHOWN = 50;

// The drive folders that hold what was typed, case aside: those whose path
// starts with it first, then the rest, each by path.
export const driveFolderItems = (
	folders: readonly string[],
	query: string,
): string[] => {
	const typed = query.trim().toLowerCase();
	const holding = folders.filter((folder) =>
		folder.toLowerCase().includes(typed),
	);
	const starts = (folder: string) => folder.toLowerCase().startsWith(typed);
	return [
		...holding.filter(starts).sort(),
		...holding.filter((folder) => !starts(folder)).sort(),
	].slice(0, DRIVE_FOLDERS_SHOWN);
};

// What happens to a folder's file once it is stored.
export type AfterIngestChoice = SourceFilter["afterIngest"]["action"];

// The folder sheet's main button: what it adds, and what it moves or
// trashes, the files not waiting; Trash asks again once `armed`.
export const folderSubmitText = ({
	scan,
	after,
	armed,
	editing,
}: {
	scan: FolderScan | undefined;
	after: AfterIngestChoice;
	armed: boolean;
	editing: boolean;
}): string => {
	// Files that wait to stay unchanged are added later.
	const now = scan === undefined ? 0 : scan.files - scan.waiting.length;
	const ready = count(now, "file", "files");
	if (armed)
		return now > 0 ? `Press again to trash ${ready}` : "Press again to add";
	if (editing) return "Save";
	if (scan === undefined) return "Add files";
	if (after === "keep") return `Add ${count(scan.files, "file", "files")}`;
	if (now === 0) return "Add folder";
	return after === "move" ? `Add and move ${ready}` : `Add and trash ${ready}`;
};

// What a folder source does with a file once it is stored, after its
// mode: "moves to ~/done".
const afterIngestText = (filter: SourceFilter) =>
	filter.afterIngest.action === "move"
		? ` · moves to ${homePath(filter.afterIngest.to)}`
		: filter.afterIngest.action === "trash"
			? " · trashes after ingest"
			: "";

// What a source reads, as its bar says it: "Filter: open, merged · last 90
// days", a folder's "Folder · sync", a drive folder's "Proton Drive · sync
// · moves to /my-files/done", named by its connector among `drives`.
export const sourceReads = (
	source: Pick<KbSource, "kind" | "ref" | "mode" | "filter">,
	drives: readonly { id: string; title: string }[],
) =>
	source.kind === "folder" || source.kind === "files"
		? `${sourceHow(source, drives)}${afterIngestText(source.filter)}`
		: sourceHow(source, drives);

// How a source reads, without what it does after ingest: Details says that
// on a row of its own.
export const sourceHow = (
	source: Pick<KbSource, "kind" | "ref" | "mode" | "filter">,
	drives: readonly { id: string; title: string }[],
) => {
	const mode = source.mode === "watch" ? "sync" : "one-time import";
	if (source.kind === "folder") return `Folder · ${mode}`;
	if (source.kind === "files") {
		const { connector } = parseFolderRef(source.ref);
		const drive = drives.find(({ id }) => id === connector);
		return `${drive?.title ?? connector} · ${mode}`;
	}
	if (source.kind !== "issues" && source.kind !== "requests")
		return source.mode === "watch" ? "Kept in sync" : "One-time import";
	const states =
		source.filter.states.length === 0 ? "all" : source.filter.states.join(", ");
	return `Filter: ${states} · ${
		source.filter.sinceDays === null
			? "any date"
			: `last ${source.filter.sinceDays} days`
	}`;
};

// Where a document came from, as the table's Source column says it: a
// folder by its name and the subfolder the file is in, "handbooks/ci"; a
// source of items by what it gives, "Pull requests"; else Uploads.
export const sourceCell = (
	document: Pick<KbDocument, "sourceUri">,
	source: Pick<KbSource, "kind" | "ref" | "name"> | undefined,
): string => {
	if (source === undefined) return "Uploads";
	if (source.kind === "files")
		return lastPart(parseFolderRef(source.ref).folder);
	if (source.kind !== "folder")
		return source.name.split(" of ")[0] ?? source.name;
	const root = source.ref.replace(/[/\\]+$/, "");
	const uri = document.sourceUri ?? "";
	const folder = uri.startsWith(root)
		? uri.slice(root.length).split(/[/\\]/).slice(1, -1)
		: [];
	return [lastPart(root), ...folder].join("/");
};

export const byteSize = (bytes: number): string =>
	bytes < 1024
		? `${bytes} B`
		: bytes < 1024 * 1024
			? `${Math.round(bytes / 1024)} KB`
			: bytes < 1024 * 1024 * 1024
				? `${(bytes / 1024 / 1024).toFixed(1)} MB`
				: `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;

export const count = (n: number, one: string, many: string) =>
	`${n.toLocaleString("en")} ${n === 1 ? one : many}`;

// A date field's text as a time: yyyy-mm-dd, or empty for none; undefined
// when it is neither.
export const parseDay = (text: string): number | null | undefined => {
	const trimmed = text.trim();
	if (trimmed === "") return null;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
	if (match === null) return undefined;
	const at = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	return Number.isNaN(at) ? undefined : at;
};

// A line of words typed in a field, as a list: split at commas.
export const splitList = (text: string): string[] =>
	text
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part !== "");

// A fact editor's fields as typed.
export type FactFields = {
	space: string;
	title: string;
	body: string;
	tags: string;
	projects: readonly string[];
	paths: string;
	keywords: string;
	reviewAt: string;
};

// What a plugin may do in a space, to follow "may" or "asks to".
export const accessText = (rights: KbRights, space: string): string =>
	rights === "write" ? `read and add to ${space}` : `read ${space}`;

export const modelCopy = (purpose: ModelState["purpose"]) =>
	MODEL_COPY[purpose];

// The pipeline's stages in order, as @yaa/kb runs them
// (docs/spec/16-knowledge-base.md, Pipeline).
export const STAGES = ["extract", "ocr", "enrich", "chunk", "embed"] as const;

// Who may read a space, as its header's Access chip says it: Private, or
// the agents of its project and the projects granted it, its bots and other
// apps: "yaa, notes-api agents".
export const accessLabel = (
	space: Pick<Space, "kind" | "name" | "privacy">,
	readers: readonly GrantableReader[],
): string => {
	if (space.privacy === "local") return "Private";
	const granted = readers.filter((reader) => reader.granted);
	const projects = [
		...(space.kind === "project" ? [space.name] : []),
		...granted
			.filter((reader) => reader.kind === "project")
			.map((reader) => reader.name),
	];
	const parts = [
		...(projects.length > 0 ? [`${projects.join(", ")} agents`] : []),
		...granted
			.filter((reader) => reader.kind === "bot")
			.map((reader) => `${reader.name} bot`),
		...(granted.some((reader) => reader.kind === "client")
			? ["other apps"]
			: []),
	];
	return parts.length === 0 ? "Only you" : parts.join(", ");
};
