import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, isAbsolute, join } from "node:path";
import {
	type DocumentChunk,
	type DocumentContent,
	type DocumentFilter,
	type DocumentKind,
	type DocumentPatch,
	type DocumentSelection,
	type FactInput,
	type FactStatus,
	type KbChange,
	type KbContributions,
	type KbModelServer,
	type KbRights,
	type KbSource,
	type NewSpace,
	pluginPrincipal,
	type SearchQuery,
	type SourceFilter,
	type SourcePage,
	type SourceTarget,
	type SpacePatch,
	searchQuery,
} from "@yaa/contracts/kb";
import { modelChoiceOfKey } from "@yaa/contracts/settings";
import * as z from "zod";
import { createBlobs } from "./blobs.ts";
import { openKbDatabase } from "./database.ts";
import { createDocumentStore } from "./documents.ts";
import { createEngineDefaults } from "./engine-defaults.ts";
import { pageImage } from "./extract/page-image.ts";
import { createFactStore } from "./facts.ts";
import { kindOf, originalName } from "./kinds.ts";
import {
	type ModelCalls,
	modelDescriber,
	modelReader,
	type PickedModel,
} from "./model-engine.ts";
import type { Models } from "./models/models.ts";
import { type BatchOf, createPipeline, type Engines } from "./pipeline.ts";
import {
	extractWithPlugin,
	type Plugins,
	pluginExtensions,
	pluginReader,
} from "./plugins.ts";
import { type Semantic, search } from "./search.ts";
import { createSources, type DriveFiles } from "./sources.ts";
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
	// Runs an agent's or a model server's model, for spaces that pick one.
	model: ModelCalls;
	plugins: Plugins;
	// What plugins contribute when the KB opens; `setContributions` changes
	// it.
	contributions: KbContributions;
	// The model servers when the KB opens; `setServers` changes them.
	servers: readonly KbModelServer[];
	// The items of a source that is not a folder that the filter keeps.
	fetch(
		target: SourceTarget,
		cursor: string | null,
		filter: SourceFilter,
	): Promise<SourcePage>;
	// What files connectors do with a drive's folder.
	drive: DriveFiles;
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

// A source's batch, and files added by hand to a space.
const syncOf = (source: KbSource): BatchOf => ({
	label: source.name,
	space: source.space,
	source: source.id,
});
const byHand = (space: string): BatchOf => ({
	label: "Added by hand",
	space,
	source: null,
});
// Suggested tags show once the model suggested them for this many of a
// space's documents.
const SUGGESTED_FOR = 3;

// The kind of document a web address gave, by its content type.
const webKind = (type: string): DocumentKind =>
	type.includes("pdf")
		? "pdf"
		: type.startsWith("image/")
			? "image"
			: type.includes("markdown")
				? "markdown"
				: type.includes("html")
					? "html"
					: "text";

const historyRow = z.object({
	stage: z.string(),
	at: z.number(),
	note: z.string(),
	model: z.string().nullable(),
	ms: z.number(),
});

// The knowledge base engine (docs/spec/16-knowledge-base.md). It trusts its
// caller: grants and privacy are checked by core before a request gets here.
export const openKnowledgeBase = ({
	dir,
	vecExtension,
	models,
	model,
	plugins,
	contributions: initialContributions,
	servers: initialServers,
	fetch,
	drive,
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
	const engineDefaults = createEngineDefaults(db);
	const documents = createDocumentStore(db, now);
	const facts = createFactStore(db, now);
	const changed = (what: KbChange["what"]) => onChange({ what });
	let semantic: Semantic | undefined;
	let contributions = initialContributions;
	const extensions = () => pluginExtensions(contributions);
	let servers = initialServers;
	// An agent's or a model server's model a space picks, if the choice
	// names one, and why the space cannot use it, if it cannot: an agent
	// reads only spaces that allow agents, a model server also local-only
	// ones where it is private.
	const pickedModel = (
		engine: string,
		agentsAllowed: boolean,
	): { picked: PickedModel | undefined; refused: string } | undefined => {
		const choice = modelChoiceOfKey(engine);
		if (choice === undefined) return undefined;
		if (!("server" in choice)) {
			return agentsAllowed
				? {
						picked: {
							engine,
							choice,
							name: `${choice.provider} · ${choice.model}`,
						},
						refused: "",
					}
				: {
						picked: undefined,
						refused: "for an agent, which this local-only space does not allow",
					};
		}
		const server = servers.find(({ id }) => id === choice.server);
		if (server === undefined) {
			return { picked: undefined, refused: "for a model server that is gone" };
		}
		return server.private || agentsAllowed
			? {
					picked: { engine, choice, name: `${server.name} · ${choice.model}` },
					refused: "",
				}
			: {
					picked: undefined,
					refused: `for ${server.name}, which this local-only space does not allow`,
				};
	};
	// A model the space picks where it may read the space; a plugin's OCR
	// engine where it runs on this machine or the space allows agents; else
	// the downloaded model the choice names.
	// "default" stands for the engine picked on the Models page, else the
	// built-in model of its purpose.
	const engines = (space: string): Engines => {
		const settings = spaces.settings(space);
		const picked = engineDefaults.read();
		const ocr =
			settings.ocr === "default" ? (picked.ocr ?? "default") : settings.ocr;
		const summary =
			settings.summary === "default"
				? (picked.text ?? "default")
				: settings.summary;
		const agentsAllowed = spaces.privacy(space) === "agents";
		const plugin = contributions.ocrEngines.find(({ id }) => id === ocr);
		const ocrModel = pickedModel(ocr, agentsAllowed);
		const summaryModel = pickedModel(summary, agentsAllowed);
		const reader =
			ocrModel !== undefined
				? ocrModel.picked && modelReader(model, space, ocrModel.picked)
				: plugin !== undefined
					? plugin.local || agentsAllowed
						? pluginReader(plugins, plugin, space)
						: undefined
					: models.reader(ocr);
		return {
			settings,
			dismissed: spaces.dismissed(space),
			reader,
			describer:
				summaryModel !== undefined
					? summaryModel.picked &&
						modelDescriber(model, space, summaryModel.picked)
					: models.describer(summary),
			waitingFor:
				settings.ocr === "off"
					? "while OCR is off for this space"
					: ocrModel !== undefined
						? ocrModel.refused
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
		queue: (document, source) => {
			pipeline.queue(document, syncOf(source));
			work();
		},
		remove: (ids) => {
			if (ids.length > 0) removeAll(ids);
		},
		fetch,
		drive,
		extensions,
		now,
		onChange: () => changed("sources"),
		onSynced,
		onSettled: (source, file) => pipeline.noteSettled(file, syncOf(source)),
		hold: (source) => pipeline.hold(syncOf(source)),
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
				pipeline.queueFrom("ocr", documents.waitingOcr(id), {
					label: `Reading scans with ${reader.name}`,
					space: id,
					source: null,
				});
			}
			if (describer !== undefined) {
				pipeline.queueFrom(
					"enrich",
					documents.undescribed(describer.model, id),
					{
						label: `Summarising with ${describer.name}`,
						space: id,
						source: null,
					},
				);
			}
		}
		const embedder = models.embedder();
		if (embedder !== undefined) {
			const vectors = openVectors(db, embedder.model, embedder.dimensions);
			semantic = { embedder, vectors };
			pipeline.queueFrom("embed", vectors.documentsMissing(), {
				label: `Embedding with ${embedder.name}`,
				space: null,
				source: null,
			});
		}
		changed("jobs");
		work();
	};

	// A document goes, and its blob once no document uses it.
	const remove = (id: number) => {
		const unused = documents.remove(id);
		if (unused !== undefined) blobs.remove(unused);
	};
	const removeAll = (ids: readonly number[]) => {
		for (const id of ids) remove(id);
		pipeline.settle();
		changed("documents");
		changed("spaces");
		changed("jobs");
	};
	const selected = (selection: DocumentSelection): number[] => {
		if ("ids" in selection) {
			for (const id of selection.ids) documents.require(id);
			return selection.ids;
		}
		requireSpace(selection.space);
		return documents.matching(selection.space, selection.filter);
	};
	const forgetAtSource = (ids: readonly number[]) => {
		for (const id of ids) {
			const { source, sourceUri } = documents.require(id);
			if (source !== null && sourceUri !== null)
				sources.forget(source, sourceUri);
		}
		changed("sources");
	};
	const requireOwn = (space: string) => {
		if (spaces.kind(space) !== "user") {
			throw new Error("Only a space of your own can be renamed or deleted");
		}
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
	pipeline.queueFrom("enrich", pipeline.outdated(), {
		label: "Processing again after an update",
		space: null,
		source: null,
	});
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
			details: [],
		});
		pipeline.queue(id, byHand(space));
		return id;
	};

	// Picks what processes the space, who may read it, how long it keeps
	// documents added by hand, and the name and icon of a space of the
	// user's; what it now picks gets to work.
	const updateSpace = (space: string, patch: SpacePatch) => {
		requireSpace(space);
		if (patch.name !== undefined || patch.icon !== undefined) {
			requireOwn(space);
		}
		spaces.update(space, patch);
		if (patch.expiryDays !== undefined) expire();
		changed("spaces");
		useModels();
	};

	return {
		spaces: () => spaces.list(),
		createSpace(space: NewSpace) {
			const id = spaces.create(space);
			changed("spaces");
			const made = spaces.list().find((found) => found.id === id);
			if (made === undefined) throw new Error(`No space ${id}`);
			return made;
		},
		// A space of the user's goes with its documents, facts and sources.
		deleteSpace(space: string) {
			requireOwn(space);
			for (const source of sources.list()) {
				if (source.space === space) sources.remove(source.id);
			}
			removeAll(documents.inSpace(space));
			spaces.remove(space);
			pipeline.settle();
			changed("spaces");
			changed("sources");
			changed("facts");
		},
		ensureSpaces(list: readonly SpaceSpec[]) {
			spaces.ensure(list);
			changed("spaces");
		},
		updateSpace,
		suggestions(space: string) {
			requireSpace(space);
			return documents.suggestions(space, SUGGESTED_FOR);
		},
		// The documents the tags were suggested for get them, and no other
		// does; from then on the summary model may pick them, as it picks from
		// every tag the space's documents have.
		acceptSuggestions(space: string, tags: readonly string[]) {
			requireSpace(space);
			for (const tag of tags) documents.settleSuggestion(space, tag, true);
			changed("documents");
		},
		dismissSuggestions(space: string, tags: readonly string[]) {
			requireSpace(space);
			for (const tag of tags) {
				spaces.dismiss(space, tag);
				documents.settleSuggestion(space, tag, false);
			}
			changed("documents");
			changed("spaces");
		},
		// Tags from before yaa kept their origin, and the model's, go; the
		// summary model, if the space has one, tags the documents again.
		resetTags(space: string) {
			requireSpace(space);
			documents.untag(space, ["earlier", "model"]);
			if (engines(space).describer !== undefined) {
				pipeline.queueFrom("enrich", documents.inSpace(space), {
					label: "Tagging again",
					space,
					source: null,
				});
				work();
				changed("jobs");
			}
			changed("documents");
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
		// A server that may now read a space puts its waiting pages to work.
		setServers(next: readonly KbModelServer[]) {
			servers = next;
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
						"SELECT stage, at, note, model, ms FROM history WHERE document = ? ORDER BY at, rowid",
					)
					.all(id)
					.map((raw) => historyRow.parse(raw)),
			};
		},
		updateDocument(patch: DocumentPatch) {
			documents.require(patch.id);
			documents.update(patch);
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
		// Its web page; else the file a folder read, if it is still there;
		// else a copy of the stored original under its name, in `opened/`.
		original(id: number): { url: string | null; path: string | null } {
			const { sourceUri, hash, title, kind } = documents.require(id);
			if (sourceUri !== null && /^https?:\/\//.test(sourceUri)) {
				return { url: sourceUri, path: null };
			}
			if (
				sourceUri !== null &&
				isAbsolute(sourceUri) &&
				existsSync(sourceUri)
			) {
				return { url: null, path: sourceUri };
			}
			const folder = join(dir, "opened", hash.slice(0, 16));
			const path = join(
				folder,
				basename(originalName(documents.fileName(id), title, kind)),
			);
			if (!existsSync(path)) {
				mkdirSync(folder, { recursive: true });
				writeFileSync(path, blobs.read(hash));
			}
			return { url: null, path };
		},
		// A deleted document of a source is not added again by its syncs.
		deleteDocuments(selection: DocumentSelection): number {
			const ids = selected(selection);
			forgetAtSource(ids);
			removeAll(ids);
			return ids.length;
		},
		// Moved documents leave their source, which no longer adds them, and
		// lose their vectors, so they are embedded again.
		moveDocuments(selection: DocumentSelection, space: string): number {
			requireSpace(space);
			const ids = selected(selection);
			forgetAtSource(ids);
			documents.move(ids, space);
			if (semantic !== undefined) {
				pipeline.queueFrom("embed", ids, {
					label: "Moved here",
					space,
					source: null,
				});
				work();
				changed("jobs");
			}
			changed("documents");
			changed("spaces");
			return ids.length;
		},
		tagDocuments(
			selection: DocumentSelection,
			tag: string,
			add: boolean,
		): number {
			const ids = selected(selection);
			documents.tag(ids, tag, add);
			changed("documents");
			return ids.length;
		},
		retryDocuments(selection: DocumentSelection): number {
			const ids = selected(selection);
			for (const id of ids) {
				pipeline.queue(id, {
					label: "Tried again",
					space: documents.require(id).space,
					source: null,
				});
			}
			work();
			changed("jobs");
			changed("documents");
			return ids.length;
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
		// A web page, or a file on the web, as its address gave it.
		async ingestUrl(space: string, url: string): Promise<number> {
			requireSpace(space);
			const response = await globalThis.fetch(url);
			if (!response.ok) {
				throw new Error(`${url} answered ${response.status}`);
			}
			const type = response.headers.get("content-type") ?? "";
			const bytes = new Uint8Array(await response.arrayBuffer());
			const id = documents.add({
				space,
				source: null,
				title: url,
				titleBy: "name",
				kind: webKind(type),
				sourceUri: url,
				fileName: null,
				hash: blobs.put(bytes),
				bytes: bytes.length,
				changedAt: null,
				date: null,
				author: null,
				tags: [],
				details: [],
			});
			pipeline.queue(id, byHand(space));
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
				details: [],
			});
			pipeline.queue(id, byHand(space));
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
			filter: SourceFilter,
		) {
			requireSpace(space);
			const source = sources.add(target, name, space, mode, filter);
			changed("sources");
			await sources.sync(source.id);
			return sources.list().find((s) => s.id === source.id) ?? source;
		},
		// Reads the source again from its start with the new filter, or a
		// folder from its new place.
		async updateSource(id: number, filter: SourceFilter, ref?: string) {
			sources.update(id, filter, ref);
			changed("sources");
			await sources.sync(id);
		},
		// Adds what the user deleted of the source again.
		async restoreSource(id: number) {
			sources.restore(id);
			changed("sources");
			await sources.sync(id);
		},
		scanFolder: (
			target: SourceTarget,
			subfolders: boolean,
			unchangedFor: number,
		) => sources.scan(target, subfolders, unchangedFor),
		// Stops following the source; its documents stay, or go but those
		// the user retitled. The number that went.
		removeSource(id: number, keep: boolean): number {
			const gone = keep ? [] : documents.fromSource(id);
			sources.remove(id);
			if (gone.length > 0) removeAll(gone);
			changed("sources");
			return gone.length;
		},
		syncSource: (id: number) => sources.sync(id),
		activity: () => pipeline.activity(),
		pause(paused: boolean) {
			pipeline.pause(paused);
			if (!paused) work();
			changed("jobs");
		},
		models: () => models.list(),
		engineDefaults: () => engineDefaults.read(),
		// What "default" stands for changes what each space that uses it
		// waits for.
		setEngineDefault(purpose: "ocr" | "text", engine: string | null) {
			engineDefaults.set(purpose, engine);
			changed("models");
			changed("spaces");
			useModels();
		},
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
