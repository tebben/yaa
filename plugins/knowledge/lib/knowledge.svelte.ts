import { errorMessage } from "@yaa/contracts/errors";
import type {
	AccessRequest,
	Activity,
	DocumentContent,
	DocumentPatch,
	Facets,
	FacetValue,
	Fact,
	FactInput,
	GrantableReader,
	KbContributions,
	KbDocument,
	KbRights,
	KbSource,
	ModelState,
	NewSpace,
	SearchResult,
	SourceFilter,
	SourcePreview,
	Space,
	SpacePatch,
	SyncMode,
} from "@yaa/contracts/kb";
import type { Project } from "@yaa/contracts/projects";
import type { SectionContext } from "@yaa/plugin-api/ui";
import { knowledgeLink } from "../format.ts";
import { createDocumentSelection } from "./document-selection.svelte.ts";
import { createFilters } from "./filters.svelte.ts";

// A space's tabs, in the order 1 to 4 pick them.
export const SPACE_TABS = [
	"overview",
	"documents",
	"sources",
	"settings",
] as const;
export type SpaceTab = (typeof SPACE_TABS)[number];

// Where the section is: a drawer entry, or a document opened from one.
export type Place =
	| { kind: "search" }
	| { kind: "facts" }
	| { kind: "inbox" }
	| { kind: "activity" }
	| { kind: "models" }
	| { kind: "space"; space: string; tab: SpaceTab }
	| {
			kind: "document";
			document: number;
			back: Exclude<Place, { kind: "document" }>;
	  };

const SEARCH_DELAY_MS = 120;
// How many of a space's documents are read at a time, as the list scrolls.
const DOCUMENT_PAGE = 200;
// The most a space's list reads again when it changes; scrolling on reads
// the rest.
const DOCUMENT_RELOAD = 1000;

const NO_ACTIVITY: Activity = {
	stages: {},
	batches: [],
	jobs: [],
	paused: false,
	leftMs: null,
};

const NO_FACETS: Facets = { kinds: [], languages: [], tags: [], sources: [] };
const NO_CONTRIBUTIONS: KbContributions = {
	extractors: [],
	ocrEngines: [],
	sources: [],
};

// A source a space can follow besides a folder, as core offers it.
export type SourceOption = {
	kind: KbSource["kind"];
	ref: string;
	name: string;
};

// The Knowledge section's state (docs/spec/16-knowledge-base.md, Knowledge
// section): what the drawer lists, the open place and what it shows. It
// reads again what `kb.changed` says changed.
export const createKnowledge = (section: SectionContext) => {
	const { kb } = section;
	let place = $state<Place>({ kind: "search" });
	let spaces = $state<Space[]>([]);
	let sources = $state<KbSource[]>([]);
	let facts = $state<Fact[]>([]);
	let activity = $state<Activity>(NO_ACTIVITY);
	let models = $state<ModelState[]>([]);
	let query = $state("");
	let scope = $state<string | undefined>(undefined);
	let result = $state<SearchResult | undefined>(undefined);
	let selected = $state(0);
	let documents = $state<KbDocument[]>([]);
	let total = $state(0);
	let readers = $state<GrantableReader[]>([]);
	let pluginGrants = $state<{ plugin: string; rights: KbRights }[]>([]);
	let access = $state<AccessRequest[]>([]);
	let contributions = $state<KbContributions>(NO_CONTRIBUTIONS);
	let open = $state<DocumentContent | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	// The fact open in the facts view: one of them, a new one, or none.
	let editing = $state<number | "new" | undefined>(undefined);
	let projects = $state<readonly Project[]>([]);
	let facets = $state<Facets>(NO_FACETS);
	let suggestions = $state<FacetValue[]>([]);
	// Whether each passage says where it ranked.
	let showRanks = $state(false);
	// The search inside the open space, and what it found.
	let spaceQuery = $state("");
	let spaceResult = $state<SearchResult | undefined>(undefined);
	// The document a space's list previews, and what it holds.
	let focused = $state<number | undefined>(undefined);
	let preview = $state<DocumentContent | undefined>(undefined);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let spaceTimer: ReturnType<typeof setTimeout> | undefined;
	let searched = 0;
	let spaceSearched = 0;

	const attempt = async (work: () => Promise<unknown>) => {
		try {
			await work();
			problem = undefined;
		} catch (error) {
			problem = errorMessage(error);
		}
	};

	const loadSpaces = () =>
		attempt(async () => {
			spaces = (await kb.request("kb.spaces", {})).spaces;
		});
	const loadSources = () =>
		attempt(async () => {
			sources = (await kb.request("kb.sources", {})).sources;
		});
	const loadFacts = () =>
		attempt(async () => {
			facts = (await kb.request("kb.facts", {})).facts;
		});
	const loadActivity = () =>
		attempt(async () => {
			activity = await kb.request("kb.activity", {});
		});
	const loadModels = () =>
		attempt(async () => {
			[models, contributions] = await Promise.all([
				kb.request("kb.models", {}).then((found) => found.models),
				kb.request("kb.contributions", {}),
			]);
		});
	const loadAccess = () =>
		attempt(async () => {
			access = (await kb.request("kb.access.requests", {})).requests;
		});
	const loadPlace = () =>
		attempt(async () => {
			if (place.kind === "space") {
				const space = place.space;
				const [listed, granted, offered, found, suggested] = await Promise.all([
					kb.request("kb.documents", {
						space,
						...spaceFilters.filter(),
						// What was shown stays shown when the list is read again.
						limit: Math.min(
							DOCUMENT_RELOAD,
							Math.max(DOCUMENT_PAGE, documents.length),
						),
					}),
					kb.request("kb.grants", { space }),
					kb.request("kb.readers", { space }),
					kb.request("kb.facets", { spaces: [space] }),
					kb.request("kb.suggestions", { space }),
				]);
				documents = listed.documents;
				total = listed.total;
				readers = offered.readers;
				pluginGrants = granted.plugins;
				facets = found;
				suggestions = suggested.tags;
			} else if (place.kind === "search") {
				facets = await kb.request("kb.facets", {
					spaces: scope === undefined ? spaces.map((s) => s.id) : [scope],
				});
			} else if (place.kind === "document") {
				open = await kb.request("kb.document", { id: place.document });
			}
		});
	const loadPreview = () =>
		attempt(async () => {
			const id = focused;
			const found =
				id === undefined ? undefined : await kb.request("kb.document", { id });
			if (focused === id) preview = found;
		});
	const selection = createDocumentSelection(() =>
		documents.map((document) => document.id),
	);
	const searchFilters = createFilters(() => void runSearch());
	const spaceFilters = createFilters(() => {
		documents = [];
		selection.clear();
		void loadPlace();
		void runSpaceSearch();
	});
	// The next documents of the space, once the list scrolls to its end.
	let loadingMore = false;
	const loadMore = async () => {
		if (place.kind !== "space" || loadingMore || documents.length >= total)
			return;
		const space = place.space;
		loadingMore = true;
		await attempt(async () => {
			const listed = await kb.request("kb.documents", {
				space,
				...spaceFilters.filter(),
				offset: documents.length,
				limit: DOCUMENT_PAGE,
			});
			if (place.kind !== "space" || place.space !== space) return;
			documents = [...documents, ...listed.documents];
			total = listed.total;
		});
		loadingMore = false;
	};
	let filteredSpace: string | undefined;
	const runSearch = async () => {
		const asked = ++searched;
		if (query.trim() === "") {
			result = undefined;
			return;
		}
		await attempt(async () => {
			const found = await kb.request("kb.search", {
				query,
				limit: 50,
				...searchFilters.filter(),
				...(scope === undefined ? {} : { spaces: [scope] }),
			});
			if (asked !== searched) return;
			result = found;
			selected = 0;
		});
	};

	const runSpaceSearch = async () => {
		const asked = ++spaceSearched;
		if (place.kind !== "space" || spaceQuery.trim() === "") {
			spaceResult = undefined;
			return;
		}
		const space = place.space;
		await attempt(async () => {
			const found = await kb.request("kb.search", {
				query: spaceQuery,
				limit: 50,
				...spaceFilters.filter(),
				spaces: [space],
			});
			if (asked === spaceSearched) spaceResult = found;
		});
	};

	kb.subscribe("kb.changed", ({ what }) => {
		if (what === "spaces") void loadSpaces();
		if (what === "sources") void loadSources();
		if (what === "facts") {
			void loadFacts();
			void loadSpaces();
		}
		if (what === "jobs") void loadActivity();
		if (what === "models") void loadModels();
		if (what === "access") {
			void loadAccess();
			void loadPlace();
		}
		if (what === "documents") {
			void loadSpaces();
			void loadPlace();
			void loadPreview();
		}
	});
	section.projects.watch((state) => {
		projects = state.projects;
	});
	void loadSpaces().then(loadPlace);
	void loadSources();
	void loadFacts();
	void loadActivity();
	void loadModels();
	void loadAccess();

	const spaceName = (id: string) =>
		spaces.find((space) => space.id === id)?.name ?? id;
	const crumbs = (): string[] => {
		switch (place.kind) {
			case "search":
				return ["Search"];
			case "facts":
				return ["Facts"];
			case "inbox":
				return ["Inbox"];
			case "activity":
				return ["Activity"];
			case "models":
				return ["Models"];
			case "space":
				return [spaceName(place.space)];
			case "document":
				return open === undefined
					? []
					: [spaceName(open.document.space), open.document.title];
		}
	};
	// Documents waiting or failed in each batch, and how many were queued.
	const progress = $derived.by(() => {
		const left = activity.batches.reduce((sum, batch) => sum + batch.left, 0);
		const total = activity.batches.reduce((sum, batch) => sum + batch.total, 0);
		return { done: total - left, total };
	});
	// Created while the section mounts, so the effect ends with it.
	$effect(() => {
		section.setCrumbs(crumbs().map((label) => ({ label })));
	});

	const go = (next: Place) => {
		// Filters, the selection and the search stay while a space's
		// documents are opened and left.
		if (next.kind === "space" && next.space !== filteredSpace) {
			spaceFilters.reset();
			selection.clear();
			filteredSpace = next.space;
			documents = [];
			suggestions = [];
			spaceQuery = "";
			spaceResult = undefined;
			focused = undefined;
			preview = undefined;
		}
		place = next;
		open = undefined;
		editing = undefined;
		void loadPlace();
	};

	const api = {
		get place() {
			return place;
		},
		get spaces() {
			return spaces;
		},
		get sources() {
			return sources;
		},
		get facts() {
			return facts.filter((fact) => fact.status === "active");
		},
		get inbox() {
			return facts.filter((fact) => fact.status === "proposed");
		},
		// Plugins' asks for spaces, waiting for an answer or refused.
		get access() {
			return access;
		},
		get waitingAccess() {
			return access.filter((ask) => ask.state === "waiting");
		},
		// What waits for the user in the inbox.
		get inboxCount() {
			return (
				facts.filter((fact) => fact.status === "proposed").length +
				access.filter((ask) => ask.state === "waiting").length
			);
		},
		get contributions() {
			return contributions;
		},
		get activity() {
			return activity;
		},
		get models() {
			return models;
		},
		get readyModels() {
			return models.filter((model) => model.state === "ready").length;
		},
		get busy() {
			return Object.values(activity.stages).some((n) => n > 0);
		},
		// Documents done of those queued in the batches Activity shows.
		get progress() {
			return progress;
		},
		get failedCount() {
			return activity.batches.reduce((sum, batch) => sum + batch.failed, 0);
		},
		get query() {
			return query;
		},
		get scope() {
			return scope;
		},
		get result() {
			return result;
		},
		// The search result picked with the arrows.
		get selected() {
			return selected;
		},
		get documents() {
			return documents;
		},
		// The documents ticked in the open space's list.
		selection,
		get focused() {
			return focused;
		},
		get preview() {
			return preview;
		},
		// Shows the document beside the list; undefined hides the preview.
		focus(id: number | undefined) {
			if (focused === id) return;
			focused = id;
			preview = undefined;
			void loadPreview();
		},
		get spaceQuery() {
			return spaceQuery;
		},
		get spaceResult() {
			return spaceResult;
		},
		setSpaceQuery(text: string) {
			spaceQuery = text;
			clearTimeout(spaceTimer);
			spaceTimer = setTimeout(() => void runSpaceSearch(), SEARCH_DELAY_MS);
		},
		get total() {
			return total;
		},
		loadMore,
		get suggestions() {
			return suggestions;
		},
		get showRanks() {
			return showRanks;
		},
		toggleRanks() {
			showRanks = !showRanks;
		},
		// Who may be granted the space, and whether they are.
		get readers() {
			return readers;
		},
		get pluginGrants() {
			return pluginGrants;
		},
		get open() {
			return open;
		},
		get problem() {
			return problem;
		},
		get projects() {
			return projects;
		},
		get editing() {
			return editing;
		},
		edit(fact: number | "new" | undefined) {
			editing = fact;
		},
		go,
		// Whether the drawer entry for this place is the one open.
		isAt: (kind: Place["kind"], space?: string) =>
			place.kind === kind && (place.kind !== "space" || place.space === space),
		// Opens a space on a tab, the overview by default.
		openSpace(space: string, tab: SpaceTab = "overview") {
			go({ kind: "space", space, tab });
		},
		spaceName,
		// The spaces as a choice offers them.
		get spaceOptions() {
			return spaces.map((space) => ({ value: space.id, label: space.name }));
		},
		projectName: (id: string) =>
			projects.find((project) => project.id === id)?.name ?? id,
		setQuery(text: string) {
			query = text;
			clearTimeout(timer);
			timer = setTimeout(() => void runSearch(), SEARCH_DELAY_MS);
		},
		setScope(space: string | undefined) {
			scope = space;
			void runSearch();
			void loadPlace();
		},
		// What narrows search results, and a space's documents.
		searchFilters,
		spaceFilters,
		get facets() {
			return facets;
		},
		// The results in the order they show: facts, then passages.
		get hits() {
			return (result?.facts.length ?? 0) + (result?.passages.length ?? 0);
		},
		select(index: number) {
			const count =
				(result?.facts.length ?? 0) + (result?.passages.length ?? 0);
			if (count === 0) return false;
			selected = Math.max(0, Math.min(count - 1, index));
			return true;
		},
		openDocument(document: number) {
			const back = place.kind === "document" ? place.back : place;
			go({ kind: "document", document, back });
		},
		back() {
			if (place.kind === "document") go(place.back);
		},
		saveFact: (id: number | undefined, fact: FactInput) =>
			attempt(() =>
				kb.request("kb.fact.save", id === undefined ? { fact } : { id, fact }),
			),
		acceptFact: (id: number) =>
			attempt(() => kb.request("kb.fact.accept", { id })),
		deleteFact: (id: number) =>
			attempt(() => kb.request("kb.fact.delete", { id })),
		updateDocument: (patch: DocumentPatch) =>
			attempt(() => kb.request("kb.document.update", patch)),
		deleteDocument: (id: number) =>
			attempt(async () => {
				await kb.request("kb.documents.delete", { selection: { ids: [id] } });
				if (place.kind === "document" && place.document === id) go(place.back);
				if (focused === id) focused = undefined;
			}),
		// Bulk actions on the documents ticked in the space; the selection
		// clears once they are done.
		deleteSelected: (space: string) =>
			attempt(async () => {
				await kb.request("kb.documents.delete", {
					selection: selection.of(space, spaceFilters.filter()),
				});
				selection.clear();
				focused = undefined;
				preview = undefined;
			}),
		moveSelected: (space: string, to: string) =>
			attempt(async () => {
				await kb.request("kb.documents.move", {
					selection: selection.of(space, spaceFilters.filter()),
					space: to,
				});
				selection.clear();
			}),
		tagSelected: (space: string, tag: string, add: boolean) =>
			attempt(() =>
				kb.request("kb.documents.tag", {
					selection: selection.of(space, spaceFilters.filter()),
					tag,
					add,
				}),
			),
		retrySelected: (space: string) =>
			attempt(async () => {
				await kb.request("kb.documents.retry", {
					selection: selection.of(space, spaceFilters.filter()),
				});
				selection.clear();
			}),
		moveDocument: (id: number, to: string) =>
			attempt(() =>
				kb.request("kb.documents.move", {
					selection: { ids: [id] },
					space: to,
				}),
			),
		// The original in the system's app for it, or its web page.
		openOriginal: (id: number) =>
			attempt(async () => {
				const { url } = await kb.request("kb.document.open", { id });
				if (url !== null) window.open(url);
			}),
		downloadModel: (id: string) =>
			attempt(() => kb.request("kb.model.download", { id })),
		removeModel: (id: string) =>
			attempt(() => kb.request("kb.model.remove", { id })),
		retryDocument: (id: number) =>
			attempt(() =>
				kb.request("kb.documents.retry", { selection: { ids: [id] } }),
			),
		// Every failed document of the batches Activity shows.
		retryFailed: () =>
			attempt(async () => {
				const ids = activity.jobs
					.filter((job) => job.state === "failed")
					.map((job) => job.document);
				if (ids.length > 0) {
					await kb.request("kb.documents.retry", { selection: { ids } });
				}
			}),
		pause: (paused: boolean) =>
			attempt(() => kb.request("kb.activity.pause", { paused })),
		addFiles: (space: string) =>
			attempt(() => kb.request("kb.pickFiles", { space })),
		addFolder: (space: string, mode: "once" | "watch") =>
			attempt(() => kb.request("kb.pickFolder", { space, mode })),
		// What a space can follow besides folders.
		sourceOptions: async (space: string): Promise<SourceOption[]> =>
			(await kb.request("kb.source.options", { space })).options,
		follow: (
			space: string,
			option: SourceOption,
			mode: SyncMode,
			filter: SourceFilter,
		) =>
			attempt(() =>
				kb.request("kb.source.add", { ...option, space, mode, filter }),
			),
		// What following the source with this filter would add now.
		previewSource: async (
			option: SourceOption,
			filter: SourceFilter,
		): Promise<SourcePreview> =>
			(
				await kb.request("kb.source.preview", {
					target: { kind: option.kind, ref: option.ref },
					filter,
				})
			).preview,
		updateSource: (id: number, filter: SourceFilter) =>
			attempt(() => kb.request("kb.source.update", { id, filter })),
		removeSource: (id: number, documents: "keep" | "remove") =>
			attempt(() => kb.request("kb.source.remove", { id, documents })),
		syncSource: (id: number) =>
			attempt(() => kb.request("kb.source.sync", { id })),
		updateSpace: (space: string, patch: SpacePatch) =>
			attempt(() => kb.request("kb.space.update", { space, ...patch })),
		// Makes a space of the user's own and opens it.
		createSpace: (space: NewSpace) =>
			attempt(async () => {
				const made = await kb.request("kb.space.create", space);
				await loadSpaces();
				go({ kind: "space", space: made.space.id, tab: "overview" });
			}),
		deleteSpace: (space: string) =>
			attempt(async () => {
				await kb.request("kb.space.delete", { space });
				go({ kind: "search" });
			}),
		acceptSuggestions: (space: string, tags: readonly string[]) =>
			attempt(() =>
				kb.request("kb.suggestion.accept", { space, tags: [...tags] }),
			),
		dismissSuggestions: (space: string, tags: readonly string[]) =>
			attempt(() =>
				kb.request("kb.suggestion.dismiss", { space, tags: [...tags] }),
			),
		renameTag: (space: string, from: string, to: string) =>
			attempt(() => kb.request("kb.tag.rename", { space, from, to })),
		removeTag: (space: string, tag: string) =>
			attempt(() => kb.request("kb.tag.remove", { space, tag })),
		resetTags: (space: string) =>
			attempt(() => kb.request("kb.tags.reset", { space })),
		// A document's passages, and a page of its original as an image.
		chunks: async (id: number) =>
			(await kb.request("kb.document.chunks", { id })).chunks,
		pageImage: async (id: number, page: number) =>
			`data:image/png;base64,${(await kb.request("kb.document.page", { id, page })).png}`,
		grant: (space: string, reader: string, granted: boolean) =>
			attempt(async () => {
				await kb.request("kb.grant", { space, reader, granted });
				await loadPlace();
			}),
		revoke: (space: string, plugin: string) =>
			attempt(async () => {
				await kb.request("kb.grant.revoke", { space, plugin });
				await loadPlace();
			}),
		answerAccess: (plugin: string, space: string, allow: boolean) =>
			attempt(() => kb.request("kb.access.answer", { plugin, space, allow })),
		// Files dropped on the section, read here since a page has no paths.
		drop: (space: string, files: readonly File[]) =>
			attempt(async () => {
				for (const file of files) {
					const bytes = new Uint8Array(await file.arrayBuffer());
					await kb.request("kb.ingest.bytes", {
						space,
						name: file.name,
						base64: toBase64(bytes),
					});
				}
			}),
		pasteText: (space: string, title: string, text: string) =>
			attempt(() => kb.request("kb.ingest.text", { space, title, text })),
		dispose() {
			clearTimeout(timer);
			clearTimeout(spaceTimer);
		},
	};
	// yaa links to the section, such as a recall card's in the chat.
	section.links.watch((path) => {
		const link = knowledgeLink(path);
		if (link === undefined) return;
		if (link.kind === "facts") go({ kind: "facts" });
		else if (link.kind === "space") api.openSpace(link.space);
		else if (link.kind === "search") {
			go({ kind: "search" });
			api.setQuery(link.query);
		} else {
			api.openDocument(link.document);
			if (link.original) void api.openOriginal(link.document);
		}
	});

	return api;
};

const toBase64 = (bytes: Uint8Array): string => {
	let binary = "";
	const CHUNK = 0x8000;
	for (let at = 0; at < bytes.length; at += CHUNK) {
		binary += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
	}
	return btoa(binary);
};

export type Knowledge = ReturnType<typeof createKnowledge>;
