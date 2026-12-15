import * as z from "zod";
import { filesProtocol } from "./files.ts";
import {
	accessRequest,
	activity,
	documentChunk,
	documentContent,
	documentFilter,
	documentPatch,
	documentSelection,
	engineChoice,
	engineDefaults,
	extractedFile,
	facets,
	facetValue,
	factInput,
	factStatus,
	folderScan,
	grantableReader,
	kbChange,
	kbContributions,
	kbDocument,
	fact as kbFact,
	kbModelServer,
	kbRights,
	kbSource,
	modelState,
	newSpace,
	searchQuery,
	searchResult,
	sourceFilter,
	sourcePage,
	sourcePreview,
	sourceTarget,
	space,
	spaceKind,
	spacePatch,
	spacePrivacy,
	syncMode,
} from "./kb.ts";
import { defineProtocol } from "./lib/define.ts";
import type { Port } from "./lib/port.ts";
import { modelChoice } from "./lib/settings/setting-spec.ts";
import { splitPort } from "./lib/split-port.ts";
import { logRecord } from "./log.ts";

const done = z.object({});
// About 64 MB of file.
const MAX_UPLOAD_BASE64 = 90_000_000;
const byId = z.object({ id: z.number().int() });

// What the user may ask of the knowledge base: the Knowledge section sends
// them to core, which passes them on to the KB process unchanged
// (docs/spec/16-knowledge-base.md). Agents reach it only through core's
// tools, within their grant.
export const kbRequests = {
	"kb.spaces": {
		params: z.object({}),
		result: z.object({ spaces: z.array(space) }),
	},
	// Makes a space of the user's own.
	"kb.space.create": { params: newSpace, result: z.object({ space }) },
	// Deletes a space of the user's, with its documents, facts and sources.
	"kb.space.delete": { params: z.object({ space: z.string() }), result: done },
	// The readers granted a space beyond their own (projects' agents, bots
	// and yaa-kb's MCP clients, by principal), and the plugins the user let
	// use it.
	"kb.grants": {
		params: z.object({ space: z.string() }),
		result: z.object({
			readers: z.array(z.string()),
			plugins: z.array(z.object({ plugin: z.string(), rights: kbRights })),
		}),
	},
	// Grants a reader a space, or takes it away. Core refuses a local-only
	// space.
	"kb.grant": {
		params: z.object({
			space: z.string(),
			reader: z.string(),
			granted: z.boolean(),
		}),
		result: done,
	},
	// Takes a plugin's access to a space away.
	"kb.grant.revoke": {
		params: z.object({ space: z.string(), plugin: z.string() }),
		result: done,
	},
	// What plugins asked to use, waiting for the user's answer or refused.
	"kb.access.requests": {
		params: z.object({}),
		result: z.object({ requests: z.array(accessRequest) }),
	},
	// Allowing grants what was asked; refusing keeps the ask, so it is not
	// asked again.
	"kb.access.answer": {
		params: z.object({
			plugin: z.string(),
			space: z.string(),
			allow: z.boolean(),
		}),
		result: done,
	},
	// The extractors, OCR engines and sources plugins contribute.
	"kb.contributions": { params: z.object({}), result: kbContributions },
	// Changes a space's name, icon, privacy, what reads its scans and
	// summarises its documents and whether the model suggests new tags.
	"kb.space.update": {
		params: spacePatch.extend({ space: z.string() }),
		result: done,
	},
	// New tags the summary model suggested for at least three of a space's
	// documents, with how many it suggested each for.
	"kb.suggestions": {
		params: z.object({ space: z.string() }),
		result: z.object({ tags: z.array(facetValue) }),
	},
	// Accept adds the tags to the documents they were suggested for, nowhere
	// else; dismiss drops them, and they are not suggested there again.
	"kb.suggestion.accept": {
		params: z.object({ space: z.string(), tags: z.array(z.string()) }),
		result: done,
	},
	"kb.suggestion.dismiss": {
		params: z.object({ space: z.string(), tags: z.array(z.string()) }),
		result: done,
	},
	// Keeps the tags the space's documents got from their sources and from
	// the user; the rest go, and the summary model, if the space has one,
	// tags them again.
	"kb.tags.reset": { params: z.object({ space: z.string() }), result: done },
	// The values the filters can take in these spaces, with counts.
	"kb.facets": {
		params: z.object({ spaces: z.array(z.string()) }),
		result: facets,
	},
	// A space's documents, newest first.
	"kb.documents": {
		params: documentFilter.extend({
			space: z.string(),
			offset: z.number().int().min(0).default(0),
			limit: z.number().int().min(1).max(1000).default(200),
		}),
		result: z.object({
			documents: z.array(kbDocument),
			total: z.number().int(),
		}),
	},
	"kb.document": { params: byId, result: documentContent },
	// Its passages in order, as they are indexed and embedded.
	"kb.document.chunks": {
		params: byId,
		result: z.object({ chunks: z.array(documentChunk) }),
	},
	// One page of a PDF or an image as the original shows it: a PNG, in
	// base64.
	"kb.document.page": {
		params: byId.extend({ page: z.number().int().min(1) }),
		result: z.object({ png: z.string() }),
	},
	"kb.document.update": { params: documentPatch, result: done },
	// Bulk actions on documents; each answers how many it acted on. A blob
	// goes once no document uses it.
	"kb.documents.delete": {
		params: z.object({ selection: documentSelection }),
		result: z.object({ count: z.number().int() }),
	},
	// Moved documents leave their source, and are embedded again there.
	"kb.documents.move": {
		params: z.object({ selection: documentSelection, space: z.string() }),
		result: z.object({ count: z.number().int() }),
	},
	// Adds the tag, as the user's, or takes it off.
	"kb.documents.tag": {
		params: z.object({
			selection: documentSelection,
			tag: z.string().trim().min(1),
			add: z.boolean(),
		}),
		result: z.object({ count: z.number().int() }),
	},
	// Runs the documents through every stage again.
	"kb.documents.retry": {
		params: z.object({ selection: documentSelection }),
		result: z.object({ count: z.number().int() }),
	},
	// Copies files into the space; the originals stay where they are.
	"kb.ingest.files": {
		params: z.object({ space: z.string(), paths: z.array(z.string()) }),
		result: z.object({ documents: z.array(z.number().int()) }),
	},
	// A file dropped on the Knowledge section, its bytes in base64.
	"kb.ingest.bytes": {
		params: z.object({
			space: z.string(),
			name: z.string().min(1),
			base64: z.string().max(MAX_UPLOAD_BASE64),
		}),
		result: z.object({ document: z.number().int() }),
	},
	// A web page, or a file on the web, by its address.
	"kb.ingest.url": {
		params: z.object({ space: z.string(), url: z.url() }),
		result: z.object({ document: z.number().int() }),
	},
	"kb.ingest.text": {
		params: z.object({
			space: z.string(),
			title: z.string().min(1),
			text: z.string().min(1),
		}),
		result: z.object({ document: z.number().int() }),
	},
	"kb.facts": {
		params: z.object({ status: factStatus.exactOptional() }),
		result: z.object({ facts: z.array(kbFact) }),
	},
	// Creates a fact, or with `id` replaces one; the user's facts are active.
	"kb.fact.save": {
		params: z.object({ id: z.number().int().exactOptional(), fact: factInput }),
		result: z.object({ fact: kbFact }),
	},
	"kb.fact.delete": { params: byId, result: done },
	// Makes a proposed fact active.
	"kb.fact.accept": { params: byId, result: done },
	"kb.search": { params: searchQuery, result: searchResult },
	"kb.sources": {
		params: z.object({}),
		result: z.object({ sources: z.array(kbSource) }),
	},
	// Once ingests what is there now; Watch also what is added or changed
	// later.
	"kb.source.add": {
		params: sourceTarget.extend({
			name: z.string().min(1),
			space: z.string(),
			mode: syncMode,
			filter: sourceFilter.default(sourceFilter.parse({})),
		}),
		result: z.object({ source: kbSource }),
	},
	// A new filter reads the source again from its start; documents the
	// filter now leaves out stay. A folder's `ref` is its new place, as when
	// the folder moved.
	"kb.source.update": {
		params: byId.extend({
			filter: sourceFilter,
			ref: z.string().min(1).exactOptional(),
		}),
		result: done,
	},
	// What the user deleted of the source, its syncs add again.
	"kb.source.restore": { params: byId, result: done },
	// What a folder, or a drive's folder, holds before it is added as a
	// source, with the files changed in the last `unchangedFor` minutes.
	"kb.folder.scan": {
		params: z.object({
			kind: z.enum(["folder", "files"]),
			ref: z.string().min(1),
			subfolders: z.boolean(),
			unchangedFor: z.number().int().nonnegative(),
		}),
		result: folderScan,
	},
	// Stops following it. Its documents stay, or go but those the user
	// retitled, which stay as added by hand.
	"kb.source.remove": {
		params: byId.extend({ documents: z.enum(["keep", "remove"]) }),
		result: z.object({ removed: z.number().int() }),
	},
	"kb.source.sync": { params: byId, result: done },
	"kb.activity": { params: z.object({}), result: activity },
	// The queue waits after the stage that runs, until resumed.
	"kb.activity.pause": {
		params: z.object({ paused: z.boolean() }),
		result: done,
	},
	"kb.models": {
		params: z.object({}),
		result: z.object({ models: z.array(modelState), defaults: engineDefaults }),
	},
	// Picks what a space's "default" reads its scans or summarises it with;
	// null for the built-in model.
	"kb.model.default": {
		params: z.object({
			purpose: z.enum(["ocr", "text"]),
			engine: engineChoice.nullable(),
		}),
		result: done,
	},
	// Starts downloading a model and what runs it; `kb.changed` tells how
	// far it got. Once it is ready, the documents are embedded.
	"kb.model.download": {
		params: z.object({ id: z.string() }),
		result: done,
	},
	// Deletes its files and the vectors it made; search goes back to keywords.
	"kb.model.remove": {
		params: z.object({ id: z.string() }),
		result: done,
	},
} as const;

export const kbEvents = {
	"kb.changed": kbChange,
} as const;

export const spaceSpec = z.object({
	id: z.string(),
	kind: spaceKind,
	name: z.string(),
	privacy: spacePrivacy,
});

// Requests from core to the KB process, which serves them, its changes and
// its log lines. Core checks every request against the caller's grant before
// it gets here.
export const kbProtocol = defineProtocol({
	requests: {
		...kbRequests,
		// Opens the KB in `dir`, first of all, and makes sure these spaces
		// exist.
		"kb.open": {
			params: z.object({
				dir: z.string(),
				spaces: z.array(spaceSpec),
				// sqlite-vec's loadable extension.
				vecExtension: z.string(),
				contributions: kbContributions,
				servers: z.array(kbModelServer),
			}),
			result: done,
		},
		// The plugins changed: what they contribute now.
		"kb.contributions.set": { params: kbContributions, result: done },
		// The model servers changed.
		"kb.servers.set": {
			params: z.object({ servers: z.array(kbModelServer) }),
			result: done,
		},
		// Makes sure these spaces exist, as projects come.
		"kb.spaces.ensure": {
			params: z.object({ spaces: z.array(spaceSpec) }),
			result: done,
		},
		// A fact an agent proposes, which waits in the inbox, or a plugin
		// writes, which is active.
		"kb.fact.add": {
			params: z.object({
				fact: factInput,
				author: z.string(),
				status: factStatus,
			}),
			result: z.object({ fact: kbFact }),
		},
		// The spaces a principal, "project:<id>" or "plugin:<id>", was granted
		// beyond its own, with its rights there: "propose" for a project's
		// agents.
		"kb.granted": {
			params: z.object({ principal: z.string() }),
			result: z.object({
				grants: z.array(
					z.object({
						space: z.string(),
						rights: z.enum(["read", "write", "propose"]),
					}),
				),
			}),
		},
		// A plugin asks to use spaces: those granted already are, those it
		// asks for anew wait for the user, and those the user refused stay so.
		"kb.access.request": {
			params: z.object({
				plugin: z.string(),
				spaces: z.array(z.string()),
				rights: kbRights,
				reason: z.string(),
			}),
			result: z.object({
				granted: z.array(z.string()),
				waiting: z.array(z.string()),
				refused: z.array(z.string()),
			}),
		},
		// Where the original of a document is, for core to open: its web
		// page, the file a folder source read if it is still there, or else a
		// copy of the stored original under its name.
		"kb.document.original": {
			params: z.object({ id: z.number().int() }),
			result: z.object({
				url: z.string().nullable(),
				path: z.string().nullable(),
			}),
		},
		// Active facts in these spaces that apply to the project.
		"kb.facts.pinned": {
			params: z.object({ spaces: z.array(z.string()), project: z.string() }),
			result: z.object({ facts: z.array(kbFact) }),
		},
	},
	events: {
		...kbEvents,
		log: logRecord,
		// A document finished ingest, and is ready.
		"kb.document.ingested": z.object({
			document: z.number().int(),
			space: z.string(),
			title: z.string(),
			source: z.number().int().nullable(),
		}),
		"kb.source.synced": z.object({
			source: z.number().int(),
			space: z.string(),
			queued: z.number().int(),
		}),
		// The user answered a plugin's ask for access.
		"kb.access.answered": z.object({
			plugin: z.string(),
			space: z.string(),
			rights: kbRights,
			granted: z.boolean(),
		}),
	},
});

export type KbProtocol = typeof kbProtocol;

// Requests from the KB process to core: the user's agent reads a space's
// scans and summarises its documents through core's one-shot, which core
// runs only for a space that allows agents; plugins' extractors and OCR
// engines read files and pages; sources other than folders give their
// items; and files connectors list, read, move and trash a drive folder's
// files, the folder named by its source's ref.
export const kbCoreProtocol = defineProtocol({
	requests: {
		"kb.files.list": {
			params: z.object({ ref: z.string().min(1), subfolders: z.boolean() }),
			result: filesProtocol.requests["files.list"].result,
		},
		"kb.files.read": {
			params: z.object({ ref: z.string().min(1), path: z.string().min(1) }),
			result: filesProtocol.requests["files.read"].result,
		},
		"kb.files.settle": {
			params: filesProtocol.requests["files.settle"].params.extend({
				ref: z.string().min(1),
			}),
			result: filesProtocol.requests["files.settle"].result,
		},
		"kb.plugin.extract": {
			params: z.object({
				extractor: z.string(),
				name: z.string(),
				base64: z.string(),
			}),
			result: extractedFile,
		},
		// A page as a PNG in base64; its text as Markdown. Core refuses an
		// engine that does not run on this machine for a local-only space.
		"kb.plugin.ocr": {
			params: z.object({
				engine: z.string(),
				space: z.string(),
				png: z.string(),
			}),
			result: z.object({ markdown: z.string() }),
		},
		"kb.source.fetch": {
			params: z.object({
				target: sourceTarget,
				filter: sourceFilter,
				cursor: z.string().nullable(),
			}),
			result: sourcePage,
		},
		// A one-shot on an agent's or a model server's model. Core refuses
		// one that may not read the space.
		"kb.model.complete": {
			params: z.object({
				space: z.string(),
				model: modelChoice,
				prompt: z.string(),
				// PNGs, in base64.
				images: z.array(z.string()),
			}),
			result: z.object({ text: z.string() }),
		},
	},
	events: {},
});

export type KbCoreProtocol = typeof kbCoreProtocol;

// The KB process's port carries both: core's requests to it, and its own to
// core.
export const kbChannels = (port: Port): { kb: Port; core: Port } => {
	const [kb, core] = splitPort(port, "kb", "core");
	return { kb, core };
};

// What core adds for the Knowledge section: the system's pickers, which only
// main can show, before ingesting what was picked, and the sources other
// than folders that a space can follow.
export const kbAppRequests = {
	// Who may be granted a space, with whether they are: the projects'
	// agents, the bots and yaa-kb's MCP clients. A project's own space is
	// read by its agents, and offered to no other reader but bots and
	// yaa-kb.
	"kb.readers": {
		params: z.object({ space: z.string() }),
		result: z.object({ readers: z.array(grantableReader) }),
	},
	// A project's issues and change requests, through its connectors, and
	// the sources plugins contribute.
	"kb.source.options": {
		params: z.object({ space: z.string() }),
		result: z.object({
			options: z.array(sourceTarget.extend({ name: z.string() })),
		}),
	},
	// The files connectors, and whether each is signed in now.
	"kb.files.connectors": {
		params: z.object({}),
		result: z.object({
			connectors: z.array(
				z.object({
					id: z.string(),
					title: z.string(),
					signedIn: z.boolean(),
				}),
			),
		}),
	},
	// Every folder of a files connector's drive, for its picker.
	"kb.files.folders": {
		params: z.object({ connector: z.string().min(1) }),
		result: filesProtocol.requests["files.folders"].result,
	},
	// What following the source with this filter would add now.
	"kb.source.preview": {
		params: z.object({ target: sourceTarget, filter: sourceFilter }),
		result: z.object({ preview: sourcePreview }),
	},
	// Opens the file a document was made from in the system's app for it;
	// for an item of a source with a web page, answers that page's address
	// for the window to open instead.
	"kb.document.open": {
		params: byId,
		result: z.object({ url: z.string().nullable() }),
	},
	// Shows the file a document was made from in the system's file manager.
	"kb.document.reveal": { params: byId, result: done },
	"kb.pickFiles": {
		params: z.object({ space: z.string() }),
		result: z.object({ documents: z.array(z.number().int()) }),
	},
	// The folder picked; null when the picker was cancelled.
	"kb.pickFolder": {
		params: z.object({}),
		result: z.object({ path: z.string().nullable() }),
	},
} as const;

// The part of core's protocol the Knowledge section speaks, which the plugin
// API's `kb` namespace exposes.
export const kbUserProtocol = defineProtocol({
	requests: { ...kbRequests, ...kbAppRequests },
	events: kbEvents,
});

export type KbUserProtocol = typeof kbUserProtocol;
