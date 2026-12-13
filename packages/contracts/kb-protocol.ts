import * as z from "zod";
import {
	activity,
	documentChunk,
	documentContent,
	documentFilter,
	documentPatch,
	facets,
	facetValue,
	factInput,
	factStatus,
	kbChange,
	kbDocument,
	fact as kbFact,
	kbSource,
	modelState,
	searchQuery,
	searchResult,
	space,
	spaceKind,
	spacePatch,
	spacePrivacy,
	syncMode,
} from "./kb.ts";
import { defineProtocol } from "./lib/define.ts";
import type { Port } from "./lib/port.ts";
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
	// The projects whose agents may read a space beyond their own.
	"kb.grants": {
		params: z.object({ space: z.string() }),
		result: z.object({ projects: z.array(z.string()) }),
	},
	"kb.grant": {
		params: z.object({
			space: z.string(),
			project: z.string(),
			granted: z.boolean(),
		}),
		result: done,
	},
	// Changes what reads a space's scans and summarises its documents, or
	// its tag vocabulary.
	"kb.space.update": {
		params: spacePatch.extend({ space: z.string() }),
		result: done,
	},
	// New tags a summary model suggested for a space's documents, with how
	// many suggested each.
	"kb.suggestions": {
		params: z.object({ space: z.string() }),
		result: z.object({ tags: z.array(facetValue) }),
	},
	// Accept adds the tag to the space's vocabulary and to the documents it
	// was suggested for; dismiss drops it, and it is not suggested again.
	"kb.suggestion.accept": {
		params: z.object({ space: z.string(), tag: z.string() }),
		result: done,
	},
	"kb.suggestion.dismiss": {
		params: z.object({ space: z.string(), tag: z.string() }),
		result: done,
	},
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
	// Its blob goes once no document uses it.
	"kb.document.delete": { params: byId, result: done },
	// Runs the document through every stage again.
	"kb.document.retry": { params: byId, result: done },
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
	// A folder: Once ingests what is in it now; Watch also what is added or
	// changed later.
	"kb.source.add": {
		params: z.object({ path: z.string(), space: z.string(), mode: syncMode }),
		result: z.object({ source: kbSource }),
	},
	// Its documents stay.
	"kb.source.remove": { params: byId, result: done },
	"kb.source.sync": { params: byId, result: done },
	"kb.activity": { params: z.object({}), result: activity },
	"kb.models": {
		params: z.object({}),
		result: z.object({ models: z.array(modelState) }),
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
		// Opens the KB in `dir`, first of all, and makes sure these spaces exist.
		"kb.open": {
			params: z.object({
				dir: z.string(),
				spaces: z.array(spaceSpec),
				// sqlite-vec's loadable extension.
				vecExtension: z.string(),
			}),
			result: done,
		},
		// Makes sure these spaces exist, as projects come.
		"kb.spaces.ensure": {
			params: z.object({ spaces: z.array(spaceSpec) }),
			result: done,
		},
		// A fact an agent proposes; it waits in the inbox.
		"kb.fact.propose": {
			params: z.object({ fact: factInput, author: z.string() }),
			result: z.object({ fact: kbFact }),
		},
		// The spaces a project's agents were granted beyond its own.
		"kb.granted": {
			params: z.object({ project: z.string() }),
			result: z.object({ spaces: z.array(z.string()) }),
		},
		// Active facts in these spaces that apply to the project.
		"kb.facts.pinned": {
			params: z.object({ spaces: z.array(z.string()), project: z.string() }),
			result: z.object({ facts: z.array(kbFact) }),
		},
	},
	events: { ...kbEvents, log: logRecord },
});

export type KbProtocol = typeof kbProtocol;

// Requests from the KB process to core: the user's agent reads a space's
// scans and summarises its documents through core's one-shot, which core
// runs only for a space that allows agents.
export const kbCoreProtocol = defineProtocol({
	requests: {
		"kb.agent.complete": {
			params: z.object({
				space: z.string(),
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
// main can show, before ingesting what was picked.
export const kbPickRequests = {
	"kb.pickFiles": {
		params: z.object({ space: z.string() }),
		result: z.object({ documents: z.array(z.number().int()) }),
	},
	// Adds the folder picked as a source; null when the picker was cancelled.
	"kb.pickFolder": {
		params: z.object({ space: z.string(), mode: syncMode }),
		result: z.object({ source: kbSource.nullable() }),
	},
} as const;

// The part of core's protocol the Knowledge section speaks, which the plugin
// API's `kb` namespace exposes.
export const kbUserProtocol = defineProtocol({
	requests: { ...kbRequests, ...kbPickRequests },
	events: kbEvents,
});

export type KbUserProtocol = typeof kbUserProtocol;
