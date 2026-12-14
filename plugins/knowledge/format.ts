import {
	AGENT_ENGINE,
	type AppliesTo,
	type DocumentFilter,
	type DocumentKind,
	FACT_MAX_LENGTH,
	type Fact,
	type FactInput,
	type GrantableReader,
	type KbContributions,
	type KbDocument,
	type KbRights,
	type KbSource,
	type Marked,
	type ModelState,
	type Passage,
	type SourceFilter,
	type Space,
	type TagOrigin,
} from "@yaa/contracts/kb";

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

export const pageLabel = (from: number | null, to: number | null): string =>
	from === null
		? ""
		: to === null || to === from
			? `Page ${from}`
			: `Pages ${from}–${to}`;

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

// The facts grouped by space, in the order the spaces are listed.
export const bySpace = (
	facts: readonly Fact[],
	spaces: readonly string[],
): { space: string; facts: Fact[] }[] =>
	spaces
		.map((space) => ({
			space,
			facts: facts.filter((fact) => fact.space === space),
		}))
		.filter((group) => group.facts.length > 0);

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

// When a source last read: the time today, else the day.
export const sourceNote = (
	source: Pick<KbSource, "syncedAt">,
	now: number,
): string =>
	source.syncedAt === null
		? "not read yet"
		: `last read ${shortTime(source.syncedAt, now)}`;

// What a plugin may do in a space, to follow "may" or "asks to".
export const accessText = (rights: KbRights, space: string): string =>
	rights === "write" ? `read and add to ${space}` : `read ${space}`;

// Where a document came from, in a word: the file's name, the issue or
// change request by its number, or "pasted".
export const originName = (
	document: Pick<KbDocument, "kind" | "sourceUri">,
): string =>
	document.sourceUri === null
		? "pasted"
		: document.kind === "issue" || document.kind === "request"
			? `${kindName(document.kind)} ${lastPart(document.sourceUri)}`
			: lastPart(document.sourceUri);

const INLINE_MARKUP = /\*\*|__|`/g;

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
// which names the downloaded model it stands for, off, the user's agent,
// which a local-only space keeps waiting, and each downloaded model by name.
export const engineOptions = (
	models: readonly ModelState[],
	purpose: "ocr" | "text",
	agents: boolean,
	plugins: KbContributions["ocrEngines"],
) => {
	const ready = models.filter(
		(model) => model.purpose === purpose && model.state === "ready",
	);
	const first = ready[0];
	return [
		{
			value: "default",
			label:
				first === undefined
					? "Default: none downloaded"
					: `Default: ${first.name}`,
		},
		{ value: "off", label: purpose === "ocr" ? "Off" : "Off: rules only" },
		{
			value: AGENT_ENGINE,
			label: agents ? "Your agent" : "Your agent: not while local only",
		},
		...ready.map((model) => ({ value: model.id, label: model.name })),
		// Plugins' engines read scans only.
		...(purpose === "ocr" ? plugins : []).map((engine) => ({
			value: engine.id,
			label:
				engine.local || agents
					? engine.title
					: `${engine.title}: not while local only`,
		})),
	];
};

// How long a space keeps documents added by hand.
export const EXPIRY_OPTIONS = [
	{ value: "never", label: "Keep them" },
	{ value: "7", label: "Forget after a week" },
	{ value: "30", label: "Forget after 30 days" },
	{ value: "90", label: "Forget after 90 days" },
	{ value: "365", label: "Forget after a year" },
] as const;

export const expiryValue = (days: number | null): string =>
	days === null ? "never" : String(days);

export const expiryDays = (value: string): number | null =>
	value === "never" ? null : Number(value);

// Where a passage ranked: by keyword, by meaning, fused and reranked.
export const scoreText = ({ ranks, score, relevance }: Passage): string =>
	[
		`keyword ${ranks.keyword === null ? "–" : `#${ranks.keyword}`}`,
		`vector ${ranks.vector === null ? "–" : `#${ranks.vector}`}`,
		`fused ${score.toFixed(4)}`,
		...(relevance === null ? [] : [`rerank ${relevance.toFixed(2)}`]),
	].join(" · ");

export const modelCopy = (purpose: ModelState["purpose"]) =>
	MODEL_COPY[purpose];

const languages = new Intl.DisplayNames(["en"], { type: "language" });

// A language's ISO 639-1 code by its English name.
export const languageName = (code: string): string =>
	languages.of(code) ?? code;

// A pipeline stage as people read it.

export const stageName = (stage: string): string =>
	stage === "ocr" ? "OCR" : `${stage.charAt(0).toUpperCase()}${stage.slice(1)}`;

// The pipeline's stages in order, as @yaa/kb runs them
// (docs/spec/16-knowledge-base.md, Pipeline).
export const STAGES = ["extract", "ocr", "enrich", "chunk", "embed"] as const;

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

// How far back a filter looks by the document's date.
export const SINCE = ["any", "month", "year"] as const;
export type Since = (typeof SINCE)[number];

export const sinceName = (since: Since): string =>
	({ any: "Any date", month: "Past 30 days", year: "Past year" })[since];

const DAY_MS = 24 * 60 * 60 * 1000;

// What the user picked to narrow documents: values of each kind of filter,
// and how far back to look.
export type Selection = {
	kinds: DocumentKind[];
	languages: string[];
	tags: string[];
	sources: number[];
	since: Since;
};

export const NO_SELECTION: Selection = {
	kinds: [],
	languages: [],
	tags: [],
	sources: [],
	since: "any",
};

// The filter a selection asks for, leaving out what it does not narrow;
// its lists are copies, so they can be sent.
export const selectionFilter = (
	selection: Selection,
	now: number,
): DocumentFilter => ({
	...(selection.kinds.length > 0 ? { kinds: [...selection.kinds] } : {}),
	...(selection.languages.length > 0
		? { languages: [...selection.languages] }
		: {}),
	...(selection.tags.length > 0 ? { tags: [...selection.tags] } : {}),
	...(selection.sources.length > 0 ? { sources: [...selection.sources] } : {}),
	...(selection.since === "any"
		? {}
		: { from: now - (selection.since === "month" ? 30 : 365) * DAY_MS }),
});

// A list with the value added, or taken out when it was there.
export const toggled = <T>(list: readonly T[], value: T): T[] =>
	list.includes(value)
		? list.filter((item) => item !== value)
		: [...list, value];

// The page being read: that of the last page mark at or above the reading
// line, each mark's top measured from the top of the view; the first page
// when none is.
export const pageAt = (
	marks: readonly { page: number; top: number }[],
	line: number,
): number => {
	let page = marks[0]?.page ?? 1;
	for (const mark of marks) {
		if (mark.top <= line) page = mark.page;
	}
	return page;
};

// What the header of an open document says about it: its space, kind,
// pages and size.
export const documentDescription = (
	document: KbDocument,
	spaceName: (id: string) => string,
): string =>
	[
		spaceName(document.space),
		document.kind.toUpperCase(),
		document.pages === null ? "" : count(document.pages, "page", "pages"),
		byteSize(document.bytes),
	]
		.filter((part) => part !== "")
		.join(" · ");

// Which spaces agents never read, as the drawer's foot says it; empty when
// all allow agents.
export const localNote = (spaces: readonly Space[]): string => {
	const local = spaces
		.filter((space) => space.privacy === "local")
		.map((space) => space.name);
	if (local.length === 0) return "";
	const names =
		local.length === 1
			? local[0]
			: `${local.slice(0, -1).join(", ")} and ${local.at(-1)}`;
	return `Only you read ${names}. No agent, bot or app does.`;
};

// What a reader's switch on a space's page says it does.
export const readerNote = (reader: GrantableReader): string =>
	({
		project: "read, and suggest facts to your Inbox",
		bot: "answers with what it reads",
		client: "any MCP client outside yaa, started with yaa-kb mcp",
	})[reader.kind];

// A reader as the space's settings list it.
export const readerName = (reader: Pick<GrantableReader, "kind" | "name">) =>
	({
		project: `Agents in ${reader.name}`,
		bot: `Bot: ${reader.name}`,
		client: "yaa-kb apps",
	})[reader.kind];

// Who reads a space, in a few words for its header: the user, then the
// readers granted it, a project's own agents first.
export const readersText = (
	space: Pick<Space, "kind" | "name" | "privacy">,
	readers: readonly GrantableReader[],
): string => {
	if (space.privacy === "local") return "Only you";
	const granted = readers.filter((reader) => reader.granted);
	const projects =
		granted.filter((reader) => reader.kind === "project").length +
		(space.kind === "project" ? 1 : 0);
	const bots = granted.filter((reader) => reader.kind === "bot").length;
	return [
		"You",
		...(space.kind === "project" && projects === 1
			? [`${space.name}'s agents`]
			: projects > 0
				? [`${projects} ${projects === 1 ? "project's" : "projects'"} agents`]
				: []),
		...(bots > 0 ? [`${bots} ${bots === 1 ? "bot" : "bots"}`] : []),
		...(granted.some((reader) => reader.kind === "client")
			? ["yaa-kb apps"]
			: []),
	].join(" · ");
};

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

// What a source of issues or change requests reads, in a few words, such as
// "merged and open · last 90 days · with comments".
export const filterText = (
	filter: SourceFilter,
	kind: KbSource["kind"],
): string => {
	if (kind !== "issues" && kind !== "requests") return "everything";
	const states =
		filter.states.length === 0
			? "all"
			: filter.states.length === 1
				? (filter.states[0] ?? "")
				: `${filter.states.slice(0, -1).join(", ")} and ${filter.states.at(-1)}`;
	return [
		states,
		filter.sinceDays === null ? "any date" : `last ${filter.sinceDays} days`,
		filter.comments ? "with comments" : "without comments",
		...(kind === "issues" && filter.labelsAsTags ? ["labels as tags"] : []),
	].join(" · ");
};

// The first filter the follow sheet offers: open and merged change
// requests, or open issues, of the last 90 days, with their comments.
export const startFilter = (kind: KbSource["kind"]): SourceFilter => ({
	states: kind === "requests" ? ["open", "merged"] : ["open"],
	sinceDays: 90,
	comments: true,
	labelsAsTags: true,
	subfolders: true,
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
		user: "you",
		model: "the model",
		earlier: "before",
	})[origin];

// A space's tabs, in the order 1 to 4 pick them.
export const SPACE_TABS = [
	"overview",
	"documents",
	"sources",
	"settings",
] as const;
export type SpaceTab = (typeof SPACE_TABS)[number];

// Where the Knowledge section is: a drawer entry, a space on a tab, or a
// document.
export type Place =
	| { kind: "search" }
	| { kind: "facts" }
	| { kind: "inbox" }
	| { kind: "activity" }
	| { kind: "models" }
	| { kind: "space"; space: string; tab: SpaceTab }
	| { kind: "document"; document: number };

// The path of a place, as yaa links to the section and navigation history
// name it (docs/spec/16-knowledge-base.md, Links).
export const placePath = (place: Place): string => {
	switch (place.kind) {
		case "space":
			return `space/${encodeURIComponent(place.space)}/${place.tab}`;
		case "document":
			return `document/${place.document}`;
		default:
			return place.kind;
	}
};

// What a path to the Knowledge section shows (docs/spec/16-knowledge-base.md,
// Links): a place, a document with its original when the path ends in
// `original`, or a search of every space for the query it names.
export type KnowledgeLink =
	| { kind: "place"; place: Place }
	| { kind: "original"; document: number }
	| { kind: "query"; query: string };

const isSpaceTab = (text: string | undefined): text is SpaceTab =>
	SPACE_TABS.some((tab) => tab === text);

export const knowledgeLink = (path: string): KnowledgeLink | undefined => {
	const [kind, id, extra] = path.split("/");
	if (id === undefined || id === "") {
		return kind === "search" ||
			kind === "facts" ||
			kind === "inbox" ||
			kind === "activity" ||
			kind === "models"
			? { kind: "place", place: { kind } }
			: undefined;
	}
	if (kind === "space") {
		const tab = extra === undefined ? "overview" : extra;
		if (!isSpaceTab(tab)) return undefined;
		return {
			kind: "place",
			place: { kind: "space", space: decodeURIComponent(id), tab },
		};
	}
	if (kind === "search")
		return { kind: "query", query: decodeURIComponent(id) };
	const document = Number(id);
	if (kind !== "document" || !Number.isInteger(document)) return undefined;
	return extra === "original"
		? { kind: "original", document }
		: { kind: "place", place: { kind: "document", document } };
};
