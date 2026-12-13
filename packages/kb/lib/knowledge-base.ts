import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import {
	AGENT_ENGINE,
	type DocumentChunk,
	type DocumentContent,
	type DocumentFilter,
	type DocumentPatch,
	type FactInput,
	type FactStatus,
	type KbChange,
	type KbContributions,
	type KbRights,
	type KbSource,
	pluginPrincipal,
	type SearchQuery,
	type SourcePage,
	type SourceTarget,
	type SpacePatch,
	searchQuery,
} from "@yaa/contracts/kb";
import * as z from "zod";
import { type Agent, agentDescriber, agentReader } from "./agent.ts";
import { createBlobs } from "./blobs.ts";
import { openKbDatabase } from "./database.ts";
import { createDocumentStore } from "./documents.ts";
import { ruleTags } from "./enrich.ts";
import { pageImage } from "./extract/page-image.ts";
import { createFactStore } from "./facts.ts";
import { kindOf } from "./kinds.ts";
import type { Models } from "./models/models.ts";
import { createPipeline, type Engines } from "./pipeline.ts";
import {
	extractWithPlugin,
	type Plugins,
	pluginExtensions,
	pluginReader,
} from "./plugins.ts";
import { type Semantic, search } from "./search.ts";
import { createSources } from "./sources.ts";
import { createSpaces, type SpaceSpec } from "./spaces.ts";
import { openVectors } from "./vectors.ts";

// How often documents past their space's expiry are looked for.
const EXPIRY_CHECK_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export type KnowledgeBaseOptions = {
	// The KB's folder: kb.db and blobs/.
	dir: string;
	// sqlite-vec's loadable extension.
	vecExtension: string;
	models: Models;
	// Reads scans and summarises documents in spaces that pick it.
	agent: Agent;
	plugins: Plugins;
	// What plugins contribute when the KB opens; `setContributions` changes
	// it.
	contributions: KbContributions;
	// The items of a source that is not a folder.
	fetch(target: SourceTarget, cursor: string | null): Promise<SourcePage>;
	spaces: readonly SpaceSpec[];
	onChange(change: KbChange): void;
	// A document finished ingest.
	onIngested(event: {
		document: number;
		space: string;
		title: string;
		source: number | null;
	}): void;
	onSynced(source: KbSource, queued: number): void;
	// The user answered a plugin's ask for access.
	onAccessAnswered(event: {
		plugin: string;
		space: string;
		rights: KbRights;
		granted: boolean;
	}): void;
	onError(message: string, error: unknown): void;
	now?: () => number;
};

const historyRow = z.object({
	stage: z.string(),
	at: z.number(),
	note: z.string(),
	ms: z.number(),
});

// The knowledge base engine (docs/spec/16-knowledge-base.md). It trusts its
// caller: grants and privacy are checked by core before a request gets here.
export const openKnowledgeBase = ({
	dir,
	vecExtension,
	models,
	agent,
	plugins,
	contributions: initialContributions,
	fetch,
	spaces: initial,
	onChange,
	onIngested,
	onSynced,
	onAccessAnswered,
	onError,
	now = Date.now,
}: KnowledgeBaseOptions) => {
	const db = openKbDatabase(dir, vecExtension);
	const blobs = createBlobs(dir);
	const spaces = createSpaces(db);
	const documents = createDocumentStore(db, now);
	const facts = createFactStore(db, now);
	const changed = (what: KbChange["what"]) => onChange({ what });
	let semantic: Semantic | undefined;
	let contributions = initialContributions;
	const extensions = () => pluginExtensions(contributions);
	// The agent where the space picks it and allows agents; a plugin's OCR
	// engine where it runs on this machine or the space allows agents; else
	// the model the choice names, if it is downloaded.
	const engines = (space: string): Engines => {
		const settings = spaces.settings(space);
		const agentsAllowed = spaces.privacy(space) === "agents";
		const byAgent = (choice: string) =>
			choice === AGENT_ENGINE && agentsAllowed;
		const plugin = contributions.ocrEngines.find(
			({ id }) => id === settings.ocr,
		);
		const reader = byAgent(settings.ocr)
			? agentReader(agent, space)
			: plugin !== undefined
				? plugin.local || agentsAllowed
					? pluginReader(plugins, plugin, space)
					: undefined
				: models.reader(settings.ocr);
		return {
			settings,
			dismissed: spaces.dismissed(space),
			reader,
			describer: byAgent(settings.summary)
				? agentDescriber(agent, space)
				: models.describer(settings.summary),
			waitingFor:
				settings.ocr === "off"
					? "while OCR is off for this space"
					: settings.ocr === AGENT_ENGINE
						? "for an agent, which this local-only space does not allow"
						: plugin !== undefined
							? `for ${plugin.title}, which runs outside this machine, which this local-only space does not allow`
							: "for an OCR model",
		};
	};
	const pipeline = createPipeline({
		db,
		blobs,
		documents,
		semantic: () => semantic,
		engines,
		extractFile: (name, bytes) =>
			extractWithPlugin(plugins, contributions, name, bytes),
		now,
		onChange: () => {
			changed("jobs");
			changed("documents");
		},
		onDone(id) {
			const { space, title, source } = documents.require(id);
			onIngested({ document: id, space, title, source });
		},
	});
	const work = () => {
		pipeline.run().catch((error: unknown) => onError("ingest stopped", error));
	};
	const sources = createSources({
		db,
		blobs,
		documents,
		queue: (document) => {
			pipeline.queue(document);
			work();
		},
		fetch,
		extensions,
		now,
		onChange: () => changed("sources"),
		onSynced,
		onError: (source, error) => onError(`syncing ${source.name} failed`, error),
	});
	const requireSpace = (id: string) => {
		if (!spaces.has(id)) throw new Error(`No space ${id}`);
	};

	// Puts the models that are there, and the agent, to work where a
	// space's settings pick them: pages that wait are read, what the summary
	// engine has not described is, and search ranks by meaning once what
	// has no vector yet is embedded.
	const useModels = () => {
		for (const { id } of spaces.list()) {
			const { reader, describer } = engines(id);
			if (reader !== undefined) {
				pipeline.queueFrom("ocr", documents.waitingOcr(id));
			}
			if (describer !== undefined) {
				pipeline.queueFrom(
					"enrich",
					documents.undescribed(describer.model, id),
				);
			}
		}
		const embedder = models.embedder();
		if (embedder !== undefined) {
			const vectors = openVectors(db, embedder.model, embedder.dimensions);
			semantic = { embedder, vectors };
			pipeline.queueFrom("embed", vectors.documentsMissing());
		}
		changed("jobs");
		work();
	};

	// A document goes, and its blob once no document uses it.
	const remove = (id: number) => {
		const unused = documents.remove(id);
		if (unused !== undefined) blobs.remove(unused);
	};
	// Deletes the documents added by hand longer ago than their space keeps
	// them.
	const expire = () => {
		let removed = 0;
		for (const { id, settings } of spaces.list()) {
			if (settings.expiryDays === null) continue;
			const old = documents.addedBefore(
				id,
				now() - settings.expiryDays * DAY_MS,
			);
			for (const document of old) remove(document);
			removed += old.length;
		}
		if (removed > 0) {
			changed("documents");
			changed("spaces");
		}
	};

	spaces.ensure(initial);
	expire();
	const expiring = setInterval(expire, EXPIRY_CHECK_MS);
	expiring.unref();
	// Documents chunked before the pipeline changed are run again from
	// enrich, which chunks and embeds them anew.
	pipeline.queueFrom("enrich", pipeline.outdated());
	useModels();
	sources.start();
	work();

	// A file copied in by hand: from a path, or dropped without one.
	const addBytes = (
		space: string,
		name: string,
		path: string | null,
		bytes: Uint8Array,
	): number => {
		const kind = kindOf(name, extensions());
		if (kind === undefined) throw new Error(`Nothing reads ${name}`);
		const id = documents.add({
			space,
			source: null,
			title: name,
			titleBy: "name",
			kind,
			sourceUri: path,
			fileName: name,
			hash: blobs.put(bytes),
			bytes: bytes.length,
			changedAt: null,
			date: null,
			author: null,
			tags: [],
		});
		pipeline.queue(id);
		return id;
	};

	// Picks what processes the space, who may read it and how long it
	// keeps documents added by hand; what it now picks gets to work. A
	// new vocabulary tags the documents there whose title, headings or
	// summary name one of its tags.
	const updateSpace = (space: string, settings: SpacePatch) => {
		requireSpace(space);
		spaces.update(space, settings);
		if (settings.expiryDays !== undefined) expire();
		const { vocabulary } = settings;
		if (vocabulary !== undefined) {
			for (const id of documents.inSpace(space)) {
				const { title, summary } = documents.require(id);
				documents.addTags(
					id,
					ruleTags(
						{ title, summary, blocks: documents.blocks(id) },
						vocabulary,
					),
				);
			}
			changed("documents");
		}
		changed("spaces");
		useModels();
	};

	return {
		spaces: () => spaces.list(),
		ensureSpaces(list: readonly SpaceSpec[]) {
			spaces.ensure(list);
			changed("spaces");
		},
		updateSpace,
		suggestions(space: string) {
			requireSpace(space);
			return documents.suggestions(space);
		},
		// The tag joins the space's vocabulary, so enrichment and the rules
		// apply it from now on, and the documents it was suggested for get it.
		acceptSuggestion(space: string, tag: string) {
			const { vocabulary } = spaces.settings(space);
			documents.settleSuggestion(space, tag, true);
			updateSpace(space, { vocabulary: [...new Set([...vocabulary, tag])] });
		},
		dismissSuggestion(space: string, tag: string) {
			requireSpace(space);
			spaces.dismiss(space, tag);
			documents.settleSuggestion(space, tag, false);
			changed("documents");
			changed("spaces");
		},
		granted: (principal: string) => spaces.granted(principal),
		grantees: (space: string) => spaces.grantees(space),
		// Grants the space with these rights, or takes it away.
		grant(
			principal: string,
			space: string,
			rights: "read" | "write" | "propose" | undefined,
		) {
			requireSpace(space);
			spaces.grant(principal, space, rights);
			changed("spaces");
		},
		accessRequests: () => spaces.accessRequests(),
		// A plugin asks for spaces it was not granted: those it has with these
		// rights it gets, the user refused stay refused, and the rest wait.
		requestAccess(
			plugin: string,
			asked: readonly string[],
			rights: KbRights,
			reason: string,
		) {
			const has = new Map(
				spaces
					.granted(pluginPrincipal(plugin))
					.map((grant) => [grant.space, grant.rights]),
			);
			const granted: string[] = [];
			const waiting: string[] = [];
			const refused: string[] = [];
			for (const space of asked) {
				requireSpace(space);
				const held = has.get(space);
				if (held === "write" || held === rights) {
					granted.push(space);
					continue;
				}
				spaces.askAccess(plugin, space, rights, reason, now());
				const state = spaces.accessRequest(plugin, space)?.state;
				(state === "refused" ? refused : waiting).push(space);
			}
			changed("access");
			return { granted, waiting, refused };
		},
		answerAccess(plugin: string, space: string, allow: boolean) {
			const rights = spaces.answerAccess(plugin, space, allow);
			changed("access");
			changed("spaces");
			onAccessAnswered({ plugin, space, rights, granted: allow });
		},
		contributions: () => contributions,
		// Plugins changed: what they contribute now goes to work, such as an
		// OCR engine a space picked.
		setContributions(next: KbContributions) {
			contributions = next;
			changed("models");
			useModels();
		},
		documents: (
			space: string,
			filter: DocumentFilter,
			offset: number,
			limit: number,
		) => documents.list(space, filter, offset, limit),
		facets: (spaces: readonly string[]) => documents.facets(spaces),
		document(id: number): DocumentContent {
			return {
				document: documents.require(id),
				blocks: documents.blocks(id),
				history: db
					.prepare(
						"SELECT stage, at, note, ms FROM history WHERE document = ? ORDER BY at, rowid",
					)
					.all(id)
					.map((raw) => historyRow.parse(raw)),
			};
		},
		updateDocument(patch: DocumentPatch) {
			if (patch.space !== undefined) requireSpace(patch.space);
			documents.update(patch);
			// A moved document lost its vectors.
			if (patch.space !== undefined && semantic !== undefined) {
				pipeline.queueFrom("embed", [patch.id]);
				work();
				changed("jobs");
			}
			changed("documents");
		},
		// Its passages, each saying whether the embedding model that is on
		// has its vector.
		chunks(id: number): DocumentChunk[] {
			documents.require(id);
			const missing = new Set(
				semantic === undefined
					? []
					: semantic.vectors.missing(id).map((chunk) => chunk.id),
			);
			return documents.chunks(id).map(({ id: chunk, ...rest }) => ({
				...rest,
				embedded: semantic !== undefined && !missing.has(chunk),
			}));
		},
		// A page of the original as a PNG.
		page(id: number, page: number): Promise<Uint8Array> {
			const { kind, hash } = documents.require(id);
			return pageImage(kind, blobs.read(hash), page);
		},
		deleteDocument(id: number) {
			remove(id);
			changed("documents");
			changed("jobs");
		},
		retryDocument(id: number) {
			documents.require(id);
			pipeline.queue(id);
			work();
			changed("jobs");
		},
		async ingestFiles(space: string, paths: readonly string[]) {
			requireSpace(space);
			const ids: number[] = [];
			for (const path of paths) {
				ids.push(addBytes(space, basename(path), path, await readFile(path)));
			}
			changed("documents");
			work();
			return ids;
		},
		ingestBytes(space: string, name: string, bytes: Uint8Array): number {
			requireSpace(space);
			const id = addBytes(space, name, null, bytes);
			changed("documents");
			work();
			return id;
		},
		ingestText(space: string, title: string, text: string): number {
			requireSpace(space);
			const bytes = new TextEncoder().encode(text);
			const id = documents.add({
				space,
				source: null,
				title,
				titleBy: "user",
				kind: "text",
				sourceUri: null,
				fileName: null,
				hash: blobs.put(bytes),
				bytes: bytes.length,
				changedAt: null,
				date: null,
				author: null,
				tags: [],
			});
			pipeline.queue(id);
			changed("documents");
			work();
			return id;
		},
		facts: (status: "active" | "proposed" | undefined) => facts.list(status),
		saveFact(id: number | undefined, input: FactInput) {
			requireSpace(input.space);
			const saved =
				id === undefined
					? facts.add(input, "active", "user")
					: facts.replace(id, input);
			changed("facts");
			return saved;
		},
		// A fact an agent proposes or a plugin writes.
		addFact(input: FactInput, author: string, status: FactStatus) {
			requireSpace(input.space);
			const saved = facts.add(input, status, author);
			changed("facts");
			return saved;
		},
		acceptFact(id: number) {
			facts.accept(id);
			changed("facts");
		},
		deleteFact(id: number) {
			facts.remove(id);
			changed("facts");
		},
		pinnedFacts: (spaceIds: readonly string[], project: string) =>
			facts.pinned(spaceIds, project),
		// Searches the given spaces, or all of them.
		search(query: SearchQuery) {
			const {
				query: text,
				spaces: asked,
				limit,
				...filter
			} = searchQuery.parse(query);
			return search({
				db,
				options: {
					query: text,
					spaces: asked ?? spaces.list().map((space) => space.id),
					filter,
					limit,
				},
				semantic,
				reranker: models.reranker(),
				onError,
			});
		},
		sources: () => sources.list(),
		async addSource(
			target: SourceTarget,
			name: string,
			space: string,
			mode: "once" | "watch",
		) {
			requireSpace(space);
			const source = sources.add(target, name, space, mode);
			changed("sources");
			await sources.sync(source.id);
			return sources.list().find((s) => s.id === source.id) ?? source;
		},
		removeSource(id: number) {
			sources.remove(id);
			changed("sources");
		},
		syncSource: (id: number) => sources.sync(id),
		activity: () => pipeline.activity(),
		models: () => models.list(),
		// Starts the download; the model is put to work once it is done.
		downloadModel(id: string) {
			models
				.download(id)
				.then(useModels)
				.catch((error: unknown) => onError(`downloading ${id} failed`, error));
		},
		// Its vectors go with it, and search goes back to keywords.
		async removeModel(id: string) {
			if (semantic?.embedder.model === id) {
				semantic.vectors.drop();
				semantic = undefined;
			}
			await models.remove(id);
		},
		// Settles once the queue is empty; for tests and the CLI.
		idle: () => pipeline.run(),
		close() {
			clearInterval(expiring);
			sources.close();
			models.close();
			db.close();
		},
	};
};

export type KnowledgeBase = ReturnType<typeof openKnowledgeBase>;
