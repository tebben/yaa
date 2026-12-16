import * as z from "zod";
import { afterIngest } from "./files.ts";

// The knowledge base's data as the KB process, core and the Knowledge
// section see it (docs/spec/16-knowledge-base.md).

// `user` spaces are the user's own, such as Personal and Work: made,
// renamed and deleted by them. yaa keeps the others: one per project, per
// plugin space and per bot.
export const spaceKind = z.enum(["user", "project", "plugin", "bot"]);

// The icons a user's space may have, by lucide name.
export const spaceIcon = z.enum([
	"folder",
	"user",
	"briefcase",
	"building-2",
	"book-open",
	"house",
	"heart-pulse",
	"graduation-cap",
	"wallet",
	"chef-hat",
	"flask-conical",
	"plane",
]);

// Where a space's readers may run: `local` is read only by local code and
// local models, never by a cloud agent; `agents` also by agents.
export const spacePrivacy = z.enum(["local", "agents"]);

// What reads a space's scans or summarises its documents: "default", the
// model of that purpose that is downloaded; "off"; a downloaded model's id;
// an agent's or a model server's model, as its `modelChoiceKey`
// (@yaa/contracts/settings); or for scans, an OCR engine a plugin
// contributes, by its id.
export const engineChoice = z.string().min(1);

// What a space's "default" stands for, for scans and for summaries: an
// engine choice other than "default" and "off", or null for the built-in
// model of that purpose.
export const engineDefaults = z.object({
	ocr: engineChoice.nullable(),
	text: engineChoice.nullable(),
});
export type EngineDefaults = z.infer<typeof engineDefaults>;

// A model server as the KB needs it: its name, for the history, and whether
// it may read local-only spaces, as one on this computer or one the user
// allows always may (docs/spec/16-knowledge-base.md, Ingest).
export const kbModelServer = z.object({
	id: z.string(),
	name: z.string(),
	private: z.boolean(),
});

// How many days a document added by hand stays; null for ever.
export const expiryDays = z.number().int().positive().nullable();

export const spaceSettings = z.object({
	ocr: engineChoice,
	summary: engineChoice,
	expiryDays,
	// Whether the summary model may suggest new tags, beyond those the
	// space's documents already have; off by default.
	suggestTags: z.boolean(),
});

const spaceName = z.string().trim().min(1).max(60);

// What the user changes of a space's settings, and its privacy; the name
// and icon only of a space of theirs.
export const spacePatch = z.object({
	name: spaceName.exactOptional(),
	icon: spaceIcon.exactOptional(),
	ocr: engineChoice.exactOptional(),
	summary: engineChoice.exactOptional(),
	expiryDays: expiryDays.exactOptional(),
	suggestTags: z.boolean().exactOptional(),
	privacy: spacePrivacy.exactOptional(),
});

// A space the user makes.
export const newSpace = z.object({
	name: spaceName,
	icon: spaceIcon,
	privacy: spacePrivacy,
});

// A plugin as the principal of a grant.
export const pluginPrincipal = (plugin: string) => `plugin:${plugin}`;

// The readers the user grants spaces to on a space's page or a bot's: a
// project's worktree agents, who propose there; a bot; and yaa-kb's MCP
// server, for MCP clients outside yaa. A reader never reads a local-only
// space.
export const projectPrincipal = (project: string) => `project:${project}`;
export const botPrincipal = (bot: string) => `bot:${bot}`;
export const KB_CLIENT_PRINCIPAL = "client:yaa-kb";

// A reader a space may be granted to, and whether it is.
export const grantableReader = z.object({
	principal: z.string(),
	kind: z.enum(["project", "bot", "client"]),
	name: z.string(),
	granted: z.boolean(),
});

// What a reader may do in a space granted to it: a project's agents
// propose facts there, the others only read.
export const readerRights = (principal: string): "read" | "propose" =>
	principal.startsWith("project:") ? "propose" : "read";

// A bot's scratch space, where it keeps what it learns.
export const botSpace = (bot: string) => `bot:${bot}`;

// The id of a space a plugin owns.
export const pluginSpaceId = (plugin: string, name: string) =>
	`plugin:${plugin}/${name}`;

export const space = z.object({
	// A user's space: "personal", "work" or "space:<uuid>"; else
	// "project:<project id>", "bot:<bot id>" or "plugin:<plugin id>/<name>".
	id: z.string(),
	kind: spaceKind,
	name: z.string(),
	// A user's space's icon; null for the others, whose kind gives theirs.
	icon: spaceIcon.nullable(),
	privacy: spacePrivacy,
	documents: z.number().int(),
	facts: z.number().int(),
	passages: z.number().int(),
	// Documents waiting for or in a stage, and those that failed one.
	processing: z.number().int(),
	failed: z.number().int(),
	settings: spaceSettings,
});

// `issue` and `request` come from a project's issue tracker and its change
// requests; `message` is a chat thread or a mail from a messages
// connector; `file` is a format a plugin's extractor reads.
export const documentKind = z.enum([
	"markdown",
	"text",
	"html",
	"pdf",
	"image",
	"issue",
	"request",
	"message",
	"file",
]);

export const documentStatus = z.enum(["processing", "ready", "failed"]);

// Where a document's tag came from: its source (an issue's labels), the
// user, the summary model, or from before yaa kept where tags came from.
export const tagOrigin = z.enum(["source", "file", "user", "model", "earlier"]);

export const documentTag = z.object({ name: z.string(), origin: tagOrigin });

export const kbDocument = z.object({
	id: z.number().int(),
	space: z.string(),
	title: z.string(),
	kind: documentKind,
	// The file or the address it came from, or null for pasted text.
	sourceUri: z.string().nullable(),
	// The name of the file it was made from; null for pasted text and for
	// the items of sources such as issues.
	fileName: z.string().nullable(),
	// The source that keeps it in sync, if any.
	source: z.number().int().nullable(),
	hash: z.string(),
	bytes: z.number().int(),
	pages: z.number().int().nullable(),
	author: z.string().nullable(),
	// What enrichment found: one line on what it is, and its language as an
	// ISO 639-1 code.
	summary: z.string().nullable(),
	language: z.string().nullable(),
	// When it is from, when it changed at its source, when it was ingested:
	// milliseconds since the epoch.
	date: z.number().nullable(),
	changedAt: z.number().nullable(),
	addedAt: z.number(),
	tags: z.array(documentTag),
	// New tags a summary model suggested, which no document of the space
	// had, waiting for the user to confirm them.
	suggestedTags: z.array(z.string()),
	status: documentStatus,
	error: z.string().nullable(),
	// Pages with no text yet, waiting for an OCR model.
	waitingOcr: z.number().int(),
	// What its source says of it beyond its text, such as a pull request's
	// state and branches, in the order to show.
	details: z.array(z.tuple([z.string(), z.string()])),
	// What the file says of itself, such as a note's front matter, in its
	// order.
	properties: z.array(z.tuple([z.string(), z.string()])),
	// Where its source put the file after ingest, and when; null while the
	// file stays.
	settled: z
		.object({
			action: z.enum(["moved", "trashed"]),
			to: z.string().nullable(),
			at: z.number(),
		})
		.nullable(),
});

// DocLang's element types (docs/decisions/0131-knowledge-base.md).
export const blockType = z.enum([
	"heading",
	"paragraph",
	"list",
	"table",
	"figure",
	"formula",
	"code",
]);

export const block = z.object({
	type: blockType,
	// A table's rows one a line, the first its header, cells joined by " | ",
	// with no outer bars and no separator row.
	text: z.string(),
	// A heading's level, 1 the highest; 0 for other blocks.
	level: z.number().int(),
	// 1-based; null where the format has no pages.
	page: z.number().int().nullable(),
});

export const documentContent = z.object({
	document: kbDocument,
	blocks: z.array(block),
	// The processing history, oldest first.
	history: z.array(
		z.object({
			stage: z.string(),
			at: z.number(),
			note: z.string(),
			// The model the stage ran, such as "Qwen3.5 2B"; null for rules.
			model: z.string().nullable(),
			ms: z.number(),
		}),
	),
});

// A passage of a document as the KB stores it: what is indexed and what is
// embedded.
export const documentChunk = z.object({
	ord: z.number().int(),
	headingPath: z.array(z.string()),
	text: z.string(),
	// What goes before its text when it is embedded.
	context: z.string(),
	pageFrom: z.number().int().nullable(),
	pageTo: z.number().int().nullable(),
	// Whether the embedding model that is on has its vector.
	embedded: z.boolean(),
});

export const factStatus = z.enum(["active", "proposed"]);

export const appliesTo = z.object({
	projects: z.array(z.string()),
	paths: z.array(z.string()),
	keywords: z.array(z.string()),
});

export const FACT_MAX_LENGTH = 2000;

export const factInput = z.object({
	space: z.string(),
	title: z.string().min(1).max(200),
	body: z.string().max(FACT_MAX_LENGTH),
	tags: z.array(z.string()).default([]),
	appliesTo: appliesTo.default({ projects: [], paths: [], keywords: [] }),
	reviewAt: z.number().nullable().default(null),
});

export const fact = factInput.extend({
	id: z.number().int(),
	status: factStatus,
	// "user", or who proposed it, such as "Claude Code · notes-api/auth".
	author: z.string(),
	createdAt: z.number(),
	updatedAt: z.number(),
});

// A range of a text to highlight: [start, end) in UTF-16 code units.
export const marks = z.array(z.tuple([z.number().int(), z.number().int()]));

export const marked = z.object({ text: z.string(), marks });

export const passage = z.object({
	chunk: z.number().int(),
	document: z.object({
		id: z.number().int(),
		title: z.string(),
		kind: documentKind,
		space: z.string(),
		date: z.number().nullable(),
		sourceUri: z.string().nullable(),
	}),
	headingPath: z.array(z.string()),
	pageFrom: z.number().int().nullable(),
	pageTo: z.number().int().nullable(),
	snippet: marked,
	// The neighbouring chunks' text, cut short; null at the document's ends.
	before: z.string().nullable(),
	after: z.string().nullable(),
	// Its fused rank score, and the reranker's match probability from 0 to
	// 1 when one took part.
	score: z.number(),
	relevance: z.number().nullable(),
	// Its place, from 1, in the keyword and the vector ranking it was fused
	// from; null where it was not in one.
	ranks: z.object({
		keyword: z.number().int().nullable(),
		vector: z.number().int().nullable(),
	}),
});

export const factHit = z.object({
	fact,
	title: marked,
	body: marked,
});

// What narrows documents: each list keeps those with any of its values,
// and all that are given must hold. A date bound leaves out documents with
// no date.
export const documentFilter = z.object({
	kinds: z.array(documentKind).exactOptional(),
	languages: z.array(z.string()).exactOptional(),
	tags: z.array(z.string()).exactOptional(),
	// The sources it came from, by id.
	sources: z.array(z.number().int()).exactOptional(),
	// Only uploads: documents with no source.
	uploads: z.literal(true).exactOptional(),
	// Only documents in these states.
	statuses: z.array(documentStatus).exactOptional(),
	// The document's date: from this time on, and before that one.
	from: z.number().exactOptional(),
	to: z.number().exactOptional(),
});

// The documents a bulk action is for: these, or every one of a space that
// the filter keeps.
export const documentSelection = z.union([
	z.object({ ids: z.array(z.number().int()).min(1) }),
	z.object({ space: z.string(), filter: documentFilter }),
]);

export const searchQuery = documentFilter.extend({
	query: z.string(),
	// The spaces to search; all the caller may read when absent.
	spaces: z.array(z.string()).exactOptional(),
	limit: z.number().int().min(1).max(100).default(20),
});

// A value a filter can take, with how many documents have it.
export const facetValue = z.object({
	value: z.string(),
	documents: z.number().int(),
});

// The values the filters can take in some spaces.
export const facets = z.object({
	kinds: z.array(facetValue.extend({ value: documentKind })),
	languages: z.array(facetValue),
	tags: z.array(facetValue),
	sources: z.array(facetValue.extend({ value: z.number().int() })),
});

export const searchResult = z.object({
	facts: z.array(factHit),
	passages: z.array(passage),
	// Whether the embedding model ranked passages by meaning beside the
	// keywords; false while it is off or could not answer.
	semantic: z.boolean(),
	// Whether the reranker put the top passages in order.
	reranked: z.boolean(),
	tookMs: z.number(),
});

export const syncMode = z.enum(["once", "watch"]);

// Where a source reads: a folder; a folder of a files connector's drive; a
// project's issues or change requests, through its connectors; a channel of
// a messages connector; or a source a plugin contributes.
export const sourceKind = z.enum([
	"folder",
	"files",
	"issues",
	"requests",
	"messages",
	"plugin",
]);

// What a source reads besides its kind: the folder's path,
// `<connector>:<folder>`, the project's id, `<connector>/<channel>`, or the
// plugin source's id.
export const sourceTarget = z.object({
	kind: sourceKind,
	ref: z.string().min(1),
});

// What a source of issues or change requests reads: the states it keeps,
// all when empty; how many days back it starts, all when null; whether it
// reads the comments; and whether an issue's labels become its tags. Other
// sources read everything.
export const sourceFilter = z.object({
	states: z.array(z.enum(["open", "merged", "closed"])).default([]),
	sinceDays: z.number().int().positive().nullable().default(null),
	comments: z.boolean().default(true),
	labelsAsTags: z.boolean().default(true),
	// Whether a folder's subfolders are read too.
	subfolders: z.boolean().default(true),
	// What a folder's or a drive's file becomes once its original is stored.
	afterIngest: afterIngest.default({ action: "keep" }),
	// Minutes a file must stay unchanged before it is read, while it is moved
	// or trashed after ingest, so a note still being written waits.
	unchangedFor: z.number().int().nonnegative().default(0),
});

// What following a source would add now: how many items its filter keeps of
// all it has, and the first few; null where it cannot tell ahead.
export const sourcePreview = z
	.object({
		count: z.number().int(),
		total: z.number().int(),
		sample: z.array(
			z.object({
				title: z.string(),
				state: z.string().nullable(),
				changedAt: z.number().nullable(),
			}),
		),
	})
	.nullable();

export const kbSource = sourceTarget.extend({
	id: z.number().int(),
	// What the user reads, such as "Issues of notes-api".
	name: z.string(),
	space: z.string(),
	mode: syncMode,
	filter: sourceFilter,
	documents: z.number().int(),
	syncedAt: z.number().nullable(),
	// Why its last sync failed; null once one works.
	error: z.string().nullable(),
	// A folder's files that no extractor reads, by name, as its last sync
	// found them.
	skipped: z.array(z.string()),
	// Items the user deleted, which a sync does not add again.
	deleted: z.number().int(),
	// A folder's files waiting to stay unchanged long enough, by name, as
	// its last sync found them.
	waiting: z.array(z.string()),
});

// What a folder holds, before it is added: its files each extractor reads,
// counted by extension, and the names of those none reads.
export const folderScan = z.object({
	files: z.number().int(),
	extensions: z.record(z.string(), z.number().int()),
	skipped: z.array(z.string()),
	// The files changed too recently to be read yet, by name.
	waiting: z.array(z.string()),
});

// An item a source that is not a folder gives: an issue with its comments,
// a change request with its discussion, or what a plugin's source reads.
// `key` stays the same while the item changes; `changedAt` says when it
// last did, and a sync runs it again only when its content changed.
export const sourceItem = z.object({
	key: z.string().min(1),
	title: z.string().min(1),
	url: z.string().nullable(),
	author: z.string().nullable(),
	// When it is from and when it last changed, in milliseconds since the
	// epoch.
	date: z.number().nullable(),
	changedAt: z.number().nullable(),
	tags: z.array(z.string()).default([]),
	// What it is beyond its text, such as its state, in the order to show.
	details: z.array(z.tuple([z.string(), z.string()])).default([]),
	content: z.discriminatedUnion("type", [
		z.object({ type: z.literal("markdown"), text: z.string() }),
		// A file, its bytes in base64, read by its extension.
		z.object({
			type: z.literal("file"),
			name: z.string().min(1),
			base64: z.string(),
		}),
	]),
});

// What a source gives from a cursor on: its items, the cursor to start the
// next sync from, and whether more wait now.
export const sourcePage = z.object({
	items: z.array(sourceItem),
	cursor: z.string().nullable(),
	more: z.boolean(),
});

// What a plugin's extractor reads from a file: its structure as blocks, and
// what the file says of its title, pages, author and date.
export const extractedFile = z.object({
	blocks: z.array(block),
	title: z.string().nullable().default(null),
	pages: z.number().int().nullable().default(null),
	author: z.string().nullable().default(null),
	date: z.number().nullable().default(null),
});

// What plugins contribute to the KB (docs/spec/16-knowledge-base.md,
// Agents and plugins): extractors by file extension, OCR engines, which
// read in a local-only space only when they run on this machine, and
// sources.
export const kbContributions = z.object({
	extractors: z.array(
		z.object({
			id: z.string(),
			title: z.string(),
			extensions: z.array(z.string()),
		}),
	),
	ocrEngines: z.array(
		z.object({ id: z.string(), title: z.string(), local: z.boolean() }),
	),
	sources: z.array(z.object({ id: z.string(), title: z.string() })),
});

// What a plugin may do in a space: read it, or also add and remove what is
// in it.
export const kbRights = z.enum(["read", "write"]);

// A plugin's ask to use a space it does not own, waiting for the user or
// refused by them.
export const accessRequest = z.object({
	plugin: z.string(),
	space: z.string(),
	rights: kbRights,
	reason: z.string(),
	state: z.enum(["waiting", "refused"]),
	at: z.number(),
});

// A space as a plugin sees it, with what it may do there.
export const pluginSpace = z.object({
	id: z.string(),
	kind: spaceKind,
	name: z.string(),
	privacy: spacePrivacy,
	rights: kbRights,
});

// What a plugin hears of the KB through `kb.watch`, for the spaces it may
// read: a document done with ingest, a source synced, and the user's answer
// to its ask for access.
export const kbPluginEvent = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("kb.document.ingested"),
		document: z.number().int(),
		space: z.string(),
		title: z.string(),
		source: z.number().int().nullable(),
	}),
	z.object({
		type: z.literal("kb.source.synced"),
		source: z.number().int(),
		space: z.string(),
		queued: z.number().int(),
	}),
	z.object({
		type: z.literal("kb.access"),
		space: z.string(),
		rights: kbRights,
		granted: z.boolean(),
	}),
]);

export const jobState = z.enum(["queued", "running", "failed"]);

// A document's next stage, and how far it got in it.
export const job = z.object({
	document: z.number().int(),
	title: z.string(),
	kind: documentKind,
	stage: z.string(),
	state: jobState,
	error: z.string().nullable(),
	at: z.number(),
	// Pages read or passages embedded so far, while the stage counts them.
	progress: z
		.object({ done: z.number().int(), total: z.number().int() })
		.nullable(),
	// The batch that queued it, if it is still kept.
	batch: z.number().int().nullable(),
});

// What queued documents together: a sync, files added by hand, a model put
// to work. `total` counts every document it queued, `left` those still
// waiting or failed.
export const batch = z.object({
	id: z.number().int(),
	label: z.string(),
	// Null for one over every space, such as a model put to work.
	space: z.string().nullable(),
	source: z.number().int().nullable(),
	at: z.number(),
	total: z.number().int(),
	left: z.number().int(),
	failed: z.number().int(),
	// What a sync did with each file after ingest: moved or trashed it, or
	// left it because it changed since it was read, or failed to.
	settled: z.array(
		z.object({
			name: z.string(),
			outcome: z.enum(["moved", "trashed", "changed", "failed"]),
			text: z.string(),
		}),
	),
});

export const activity = z.object({
	// Jobs waiting or running, by stage.
	stages: z.record(z.string(), z.number().int()),
	// Batches with documents left, then those done in the last hour,
	// newest first.
	batches: z.array(batch),
	// Each batch's running and failed jobs and its next few queued ones, and
	// the jobs of no batch.
	jobs: z.array(job),
	// Whether the queue waits until the user resumes it.
	paused: z.boolean(),
	// About how long what is left takes, from recent documents; null before
	// any finished.
	leftMs: z.number().nullable(),
});

// The user's own tags replace those they removed; a tag that stays keeps
// where it came from.
export const documentPatch = z.object({
	id: z.number().int(),
	title: z.string().min(1).exactOptional(),
	date: z.number().nullable().exactOptional(),
	tags: z.array(z.string()).exactOptional(),
	// The user's summary, which enrichment keeps; null hands it back to
	// enrichment, which writes it again when the document is processed.
	summary: z.string().min(1).nullable().exactOptional(),
});

// A model the KB can download and run (docs/spec/16-knowledge-base.md,
// Model runtime). `bytes` counts all it downloads, the runtime included
// while that is not there yet.
export const modelState = z.object({
	id: z.string(),
	name: z.string(),
	purpose: z.enum(["embedding", "ocr", "text", "rerank"]),
	bytes: z.number().int(),
	state: z.enum(["absent", "downloading", "ready", "failed"]),
	received: z.number().int(),
	error: z.string().nullable(),
});

// What changed, so a view knows what to read again.
export const kbChange = z.object({
	what: z.enum([
		"spaces",
		"documents",
		"facts",
		"sources",
		"jobs",
		"models",
		"access",
	]),
});

export type SpaceKind = z.infer<typeof spaceKind>;
export type SpaceIcon = z.infer<typeof spaceIcon>;
export type NewSpace = z.infer<typeof newSpace>;
export type TagOrigin = z.infer<typeof tagOrigin>;
export type DocumentTag = z.infer<typeof documentTag>;
export type DocumentSelection = z.infer<typeof documentSelection>;
export type SourceFilter = z.infer<typeof sourceFilter>;
export type SourcePreview = z.infer<typeof sourcePreview>;
export type Batch = z.infer<typeof batch>;
export type SpacePrivacy = z.infer<typeof spacePrivacy>;
export type Space = z.infer<typeof space>;
export type SpaceSettings = z.infer<typeof spaceSettings>;
export type SpacePatch = z.infer<typeof spacePatch>;
export type DocumentChunk = z.infer<typeof documentChunk>;
export type DocumentFilter = z.infer<typeof documentFilter>;
export type Facets = z.infer<typeof facets>;
export type FacetValue = z.infer<typeof facetValue>;
export type DocumentKind = z.infer<typeof documentKind>;
export type DocumentStatus = z.infer<typeof documentStatus>;
export type KbDocument = z.infer<typeof kbDocument>;
export type BlockType = z.infer<typeof blockType>;
export type Block = z.infer<typeof block>;
export type DocumentContent = z.infer<typeof documentContent>;
export type AppliesTo = z.infer<typeof appliesTo>;
export type FactStatus = z.infer<typeof factStatus>;
export type FactInput = z.input<typeof factInput>;
export type Fact = z.infer<typeof fact>;
export type Marked = z.infer<typeof marked>;
export type Passage = z.infer<typeof passage>;
export type FactHit = z.infer<typeof factHit>;
export type SearchQuery = z.input<typeof searchQuery>;
export type SearchResult = z.infer<typeof searchResult>;
export type SyncMode = z.infer<typeof syncMode>;
export type KbSource = z.infer<typeof kbSource>;
export type FolderScan = z.infer<typeof folderScan>;
export type GrantableReader = z.infer<typeof grantableReader>;
export type SourceKind = z.infer<typeof sourceKind>;
export type SourceTarget = z.infer<typeof sourceTarget>;
export type SourceItem = z.infer<typeof sourceItem>;
export type SourcePage = z.infer<typeof sourcePage>;
// What a plugin's source returns, before defaults are filled in.
export type SourcePageInput = z.input<typeof sourcePage>;
export type ExtractedFile = z.infer<typeof extractedFile>;
export type ExtractedFileInput = z.input<typeof extractedFile>;
export type KbModelServer = z.infer<typeof kbModelServer>;
export type KbContributions = z.infer<typeof kbContributions>;
export type KbRights = z.infer<typeof kbRights>;
export type AccessRequest = z.infer<typeof accessRequest>;
export type PluginSpace = z.infer<typeof pluginSpace>;
export type KbPluginEvent = z.infer<typeof kbPluginEvent>;
export type Job = z.infer<typeof job>;
export type Activity = z.infer<typeof activity>;
export type DocumentPatch = z.infer<typeof documentPatch>;
export type KbChange = z.infer<typeof kbChange>;
export type ModelState = z.infer<typeof modelState>;

// Obsidian's `[[Page]]`, `[[Page|label]]` and `![[Page]]` links as the text
// a reader sees, as the knowledge base reads a note and shows it.
export const plainWikilinks = (text: string): string =>
	text.replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, page, label) =>
		String(label ?? page).trim(),
	);
