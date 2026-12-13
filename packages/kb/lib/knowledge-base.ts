import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type {
	DocumentContent,
	DocumentFilter,
	DocumentPatch,
	FactInput,
	KbChange,
	SearchQuery,
	SpacePatch,
} from "@yaa/contracts/kb";
import { searchQuery } from "@yaa/contracts/kb";
import * as z from "zod";
import { createBlobs } from "./blobs.ts";
import { openKbDatabase } from "./database.ts";
import { createDocumentStore } from "./documents.ts";
import { ruleTags } from "./enrich.ts";
import { createFactStore } from "./facts.ts";
import { kindOf } from "./kinds.ts";
import type { Models } from "./models/models.ts";
import { createPipeline } from "./pipeline.ts";
import { type Semantic, search } from "./search.ts";
import { createSources } from "./sources.ts";
import { createSpaces, type SpaceSpec } from "./spaces.ts";
import { openVectors } from "./vectors.ts";

export type KnowledgeBaseOptions = {
	// The KB's folder: kb.db and blobs/.
	dir: string;
	// sqlite-vec's loadable extension.
	vecExtension: string;
	models: Models;
	spaces: readonly SpaceSpec[];
	onChange(change: KbChange): void;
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
	spaces: initial,
	onChange,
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
	const pipeline = createPipeline({
		db,
		blobs,
		documents,
		semantic: () => semantic,
		engines: (space) => {
			const settings = spaces.settings(space);
			return {
				settings,
				reader: models.reader(settings.ocr),
				describer: models.describer(settings.summary),
			};
		},
		now,
		onChange: () => {
			changed("jobs");
			changed("documents");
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
		now,
		onChange: () => changed("sources"),
		onError: (source, error) => onError(`syncing ${source.path} failed`, error),
	});
	const requireSpace = (id: string) => {
		if (!spaces.has(id)) throw new Error(`No space ${id}`);
	};

	// Puts the models that are there to work, each where a space's settings
	// pick it: pages that wait are read, what the summary model has not
	// described is, and search ranks by meaning once what has no vector yet
	// is embedded.
	const useModels = () => {
		for (const { id, settings } of spaces.list()) {
			if (models.reader(settings.ocr) !== undefined) {
				pipeline.queueFrom("ocr", documents.waitingOcr(id));
			}
			const describer = models.describer(settings.summary);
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

	spaces.ensure(initial);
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
		const kind = kindOf(name);
		if (kind === undefined) throw new Error(`No extractor for ${name} yet`);
		const id = documents.add({
			space,
			source: null,
			title: name,
			titleBy: "name",
			kind,
			sourceUri: path,
			hash: blobs.put(bytes),
			bytes: bytes.length,
			changedAt: null,
		});
		pipeline.queue(id);
		return id;
	};

	return {
		spaces: () => spaces.list(),
		ensureSpaces(list: readonly SpaceSpec[]) {
			spaces.ensure(list);
			changed("spaces");
		},
		// Picks what processes the space; what it now picks gets to work. A
		// new vocabulary tags the documents there whose title, headings or
		// summary name one of its tags.
		updateSpace(space: string, settings: SpacePatch) {
			requireSpace(space);
			spaces.update(space, settings);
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
		},
		granted: (principal: string) => spaces.granted(principal),
		grantees: (space: string) => spaces.grantees(space),
		grant(principal: string, space: string, granted: boolean) {
			requireSpace(space);
			spaces.grant(principal, space, granted);
			changed("spaces");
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
		deleteDocument(id: number) {
			const unused = documents.remove(id);
			if (unused !== undefined) blobs.remove(unused);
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
				hash: blobs.put(bytes),
				bytes: bytes.length,
				changedAt: null,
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
		proposeFact(input: FactInput, author: string) {
			requireSpace(input.space);
			const saved = facts.add(input, "proposed", author);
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
		async addSource(path: string, space: string, mode: "once" | "watch") {
			requireSpace(space);
			const source = sources.add(path, space, mode);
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
			sources.close();
			models.close();
			db.close();
		},
	};
};

export type KnowledgeBase = ReturnType<typeof openKnowledgeBase>;
