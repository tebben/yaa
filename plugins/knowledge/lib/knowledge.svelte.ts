import { toBase64 } from "@yaa/contracts/base64";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	AccessRequest,
	Activity,
	DocumentContent,
	DocumentPatch,
	EngineDefaults,
	Facets,
	FacetValue,
	Fact,
	FactInput,
	FolderScan,
	GrantableReader,
	KbContributions,
	KbDocument,
	KbRights,
	KbSource,
	ModelState,
	NewSpace,
	SourceFilter,
	SourcePreview,
	Space,
	SpacePatch,
	SyncMode,
} from "@yaa/contracts/kb";
import type { Project } from "@yaa/contracts/projects";
import type { ModelOption, SectionContext } from "@yaa/plugin-api/ui";
import {
	folderName,
	knowledgeLink,
	type Place,
	placePath,
	type Shown,
	type SpaceView,
	shown,
	spacePlace,
} from "../format.ts";
import { createLibrary } from "./library.svelte.ts";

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
// How many failed documents a space's home lists.
const FAILED_SHOWN = 3;

// A source a space can follow besides a folder, as core offers it.
export type SourceOption = {
	kind: KbSource["kind"];
	ref: string;
	name: string;
};

// A files connector, such as Proton Drive, and whether it is signed in.
export type Drive = { id: string; title: string; signedIn: boolean };

// Where a folder source reads: a folder here, or a drive's folder.
export type FolderTarget =
	| { kind: "folder"; ref: string }
	| { kind: "files"; ref: string };

// How a step of navigation is recorded: as a new history entry, in place of
// the current one, or not at all, as when history itself goes back.
type Record = "push" | "replace" | "none";

// The Knowledge section's state (docs/spec/16-knowledge-base.md, Knowledge
// section): what the drawer lists, the place it shows and what that place
// holds: a space's table and its home, the open document. It reads again
// what `kb.changed` says changed.
export const createKnowledge = (section: SectionContext) => {
	const { kb } = section;
	// The section opens on a search of every space.
	const start: Place = { kind: "search", query: "", shown: null };
	let place = $state<Place>(start);
	let spaces = $state.raw<Space[]>([]);
	let sources = $state.raw<KbSource[]>([]);
	let facts = $state.raw<Fact[]>([]);
	let activity = $state.raw<Activity>(NO_ACTIVITY);
	let models = $state.raw<ModelState[]>([]);
	let engineDefaults = $state.raw<EngineDefaults>({ ocr: null, text: null });
	let readers = $state.raw<GrantableReader[]>([]);
	let pluginGrants = $state.raw<{ plugin: string; rights: KbRights }[]>([]);
	let access = $state.raw<AccessRequest[]>([]);
	let contributions = $state.raw<KbContributions>(NO_CONTRIBUTIONS);
	let drives = $state.raw<Drive[]>([]);
	// The agents' and model servers' models a space may pick, once a picker
	// asked for them; checking them takes seconds.
	let modelChoices = $state.raw<readonly ModelOption[]>([]);
	let checkingModels = false;
	let projects = $state.raw<readonly Project[]>([]);
	let facets = $state.raw<Facets>(NO_FACETS);
	let suggestions = $state.raw<FacetValue[]>([]);
	let failed = $state.raw<KbDocument[]>([]);
	let open = $state.raw<DocumentContent | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	// The spaces whose sources the drawer shows.
	let expanded = $state.raw<ReadonlySet<string>>(new Set());

	const attempt = async (work: () => Promise<unknown>) => {
		try {
			await work();
			problem = undefined;
		} catch (error) {
			problem = errorMessage(error);
		}
	};
	const library = createLibrary(kb, attempt);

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
			const [found, offered] = await Promise.all([
				kb.request("kb.models", {}),
				kb.request("kb.contributions", {}),
			]);
			models = found.models;
			engineDefaults = found.defaults;
			contributions = offered;
		});
	const loadDrives = () =>
		attempt(async () => {
			drives = (await kb.request("kb.files.connectors", {})).connectors;
		});
	const loadAccess = () =>
		attempt(async () => {
			access = (await kb.request("kb.access.requests", {})).requests;
		});
	// What a space's home and filter chips show: who may read it, its tags
	// and kinds, the model's suggested tags and its failed documents.
	const loadSpace = () =>
		attempt(async () => {
			const space =
				place.kind === "space" || place.kind === "settings"
					? place.space
					: undefined;
			if (space === undefined) {
				facets = await kb.request("kb.facets", {
					spaces: spaces.map((s) => s.id),
				});
				return;
			}
			const [granted, offered, found, suggested, broken] = await Promise.all([
				kb.request("kb.grants", { space }),
				kb.request("kb.readers", { space }),
				kb.request("kb.facets", { spaces: [space] }),
				kb.request("kb.suggestions", { space }),
				kb.request("kb.documents", {
					space,
					statuses: ["failed"],
					limit: FAILED_SHOWN,
				}),
			]);
			pluginGrants = granted.plugins;
			readers = offered.readers;
			facets = found;
			suggestions = suggested.tags;
			failed = broken.documents;
		});
	const shownOf = (at: Place): Shown | null =>
		at.kind === "space" || at.kind === "search" ? at.shown : null;
	const withShown = (at: Place, next: Shown | null): Place => {
		if (at.kind === "space") return { ...at, shown: next };
		if (at.kind === "search") return { ...at, shown: next };
		return at;
	};
	const loadOpen = () =>
		attempt(async () => {
			const id = shownOf(place)?.document;
			const found =
				id === undefined ? undefined : await kb.request("kb.document", { id });
			if (shownOf(place)?.document === id) open = found;
		});

	kb.subscribe("kb.changed", ({ what }) => {
		if (what === "spaces") void loadSpaces();
		if (what === "sources") void loadSources();
		if (what === "facts") {
			void loadFacts();
			void loadSpaces();
		}
		if (what === "jobs") {
			void loadActivity();
			void library.reload();
		}
		if (what === "models") void loadModels();
		if (what === "access") {
			void loadAccess();
			void loadSpace();
		}
		if (what === "documents") {
			void loadSpaces();
			void library.reload();
			void loadSpace();
			void loadOpen();
		}
	});
	section.projects.watch((state) => {
		projects = state.projects;
	});
	void loadSpaces();
	void loadSources();
	void loadFacts();
	void loadActivity();
	void loadModels();
	void loadAccess();
	void loadDrives();

	const spaceOf = (id: string) => spaces.find((space) => space.id === id);
	const spaceName = (id: string) => spaceOf(id)?.name ?? id;
	const sourceOf = (id: number) => sources.find((source) => source.id === id);

	const crumbs = (): string[] => {
		switch (place.kind) {
			case "search":
				return [
					place.query === "" ? "Search all spaces" : `Search “${place.query}”`,
					...(open === undefined || place.shown === null
						? []
						: [open.document.title]),
				];
			case "inbox":
				return ["Inbox"];
			case "activity":
				return ["Activity"];
			case "models":
				return ["Models"];
			case "settings":
				return [spaceName(place.space), "Settings"];
			case "space": {
				const view = place.view;
				const viewCrumb =
					view.kind === "source"
						? [sourceOf(view.source)?.name ?? "Source"]
						: view.kind === "uploads"
							? ["Uploads"]
							: view.kind === "facts"
								? ["Facts"]
								: [];
				const shownCrumbs =
					place.shown === null || open === undefined
						? []
						: [
								open.document.fileName ?? open.document.title,
								...(place.shown.details ? ["Details"] : []),
							];
				return [
					spaceName(place.space),
					...viewCrumb,
					...(place.query === "" ? [] : [`Search “${place.query}”`]),
					...shownCrumbs,
				];
			}
		}
	};
	$effect(() => {
		section.setCrumbs(crumbs().map((label) => ({ label })));
	});

	// Shows a place, recorded in navigation history as `record` says.
	const go = (next: Place, record: Record = "push") => {
		const before = shownOf(place)?.document;
		place = next;
		if (next.kind === "space") {
			library.show(next.space, next.view);
			if (library.query !== next.query) library.setQuery(next.query);
		} else if (next.kind === "search") {
			library.show(undefined, { kind: "all" });
			if (library.query !== next.query) library.setQuery(next.query);
		}
		const after = shownOf(next)?.document;
		if (after !== before) {
			open = undefined;
			void loadOpen();
		}
		if (after !== undefined) library.focus(after);
		void loadSpace();
		if (record !== "none")
			section.links.visit(placePath(next), { replace: record === "replace" });
	};
	// The same place with something else beside the table.
	const besides = (patch: Partial<Extract<Place, { kind: "space" }>>) =>
		place.kind === "space" ? { ...place, ...patch } : undefined;

	// Shows a document by its id alone, in its space, at a page.
	const showDocument = (id: number, page: number | null, record: Record) =>
		attempt(async () => {
			const content = await kb.request("kb.document", { id });
			go(
				{
					...spacePlace(content.document.space),
					shown: shown(id, page),
				},
				record,
			);
		});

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
		spaceSources: (space: string) =>
			sources.filter((source) => source.space === space),
		sourceOf,
		spaceOf,
		spaceName,
		// The spaces as a choice lists them.
		get spaceOptions() {
			return spaces.map((space) => ({ value: space.id, label: space.name }));
		},
		// The facts of a space, the user's and those accepted.
		spaceFacts: (space: string) =>
			facts.filter((fact) => fact.space === space && fact.status === "active"),
		factOf: (id: number) => facts.find((fact) => fact.id === id),
		get inbox() {
			return facts.filter((fact) => fact.status === "proposed");
		},
		get access() {
			return access;
		},
		get waitingAccess() {
			return access.filter((ask) => ask.state === "waiting");
		},
		get inboxCount() {
			return (
				facts.filter((fact) => fact.status === "proposed").length +
				access.filter((ask) => ask.state === "waiting").length
			);
		},
		get contributions() {
			return contributions;
		},
		get modelChoices() {
			return modelChoices;
		},
		// Checks the agents and model servers once a picker shows.
		checkModelChoices() {
			if (checkingModels) return;
			checkingModels = true;
			section.models.list().then(
				(found) => {
					modelChoices = found;
				},
				// A failed check leaves only the KB's own choices.
				() => undefined,
			);
		},
		get activity() {
			return activity;
		},
		get models() {
			return models;
		},
		get engineDefaults() {
			return engineDefaults;
		},
		get readyModels() {
			return models.filter((model) => model.state === "ready").length;
		},
		get busy() {
			return Object.values(activity.stages).some((n) => n > 0);
		},
		// Documents done of those queued in the batches Activity shows.
		get progress() {
			const left = activity.batches.reduce((sum, batch) => sum + batch.left, 0);
			const total = activity.batches.reduce(
				(sum, batch) => sum + batch.total,
				0,
			);
			return { done: total - left, total };
		},
		get failedCount() {
			return activity.batches.reduce((sum, batch) => sum + batch.failed, 0);
		},
		get readers() {
			return readers;
		},
		get pluginGrants() {
			return pluginGrants;
		},
		get facets() {
			return facets;
		},
		get suggestions() {
			return suggestions;
		},
		// A few of the space's failed documents, for its home.
		get failed() {
			return failed;
		},
		get projects() {
			return projects;
		},
		projectName: (id: string) =>
			projects.find((project) => project.id === id)?.name ?? id,
		get problem() {
			return problem;
		},
		// The document open beside the table, once read.
		get open() {
			return open;
		},
		library,
		go,
		// Whether the drawer's entry for this place is the one open.
		isAt(kind: Place["kind"], space?: string, view?: SpaceView) {
			if (place.kind !== kind) return false;
			if (place.kind === "settings") return place.space === space;
			if (place.kind !== "space") return true;
			return (
				place.space === space &&
				(view === undefined ||
					JSON.stringify(view) === JSON.stringify(place.view))
			);
		},
		openSpace(space: string, view: SpaceView = { kind: "all" }) {
			go(spacePlace(space, view));
		},
		openSettings(space: string) {
			go({ kind: "settings", space });
		},
		openSearch() {
			go({ kind: "search", query: "", shown: null });
		},
		get expanded() {
			return expanded;
		},
		toggleExpanded(space: string) {
			const next = new Set(expanded);
			if (next.has(space)) next.delete(space);
			else next.add(space);
			expanded = next;
		},
		// Shows a row's document beside the table: a row moves in place.
		showRow(id: number) {
			library.focus(id);
			if (place.kind === "space" || place.kind === "search")
				go({ ...place, shown: shown(id) }, "replace");
		},
		// Shows a passage's document at its page; the first one shown from a
		// result list is a step of its own.
		showPassage(id: number, page: number | null) {
			if (place.kind === "space" || place.kind === "search")
				go(
					{ ...place, shown: shown(id, page) },
					place.shown === null ? "push" : "replace",
				);
		},
		showDocument: (id: number, page: number | null = null) =>
			showDocument(id, page, "push"),
		// Closes the viewer: the space's home again.
		closeDocument() {
			if (place.kind === "space" || place.kind === "search")
				go({ ...place, shown: null }, "replace");
		},
		setDetails(details: boolean) {
			const at = shownOf(place);
			if (at !== null && at.details !== details)
				go(withShown(place, { ...at, details }));
		},
		setReading(reading: boolean) {
			const at = shownOf(place);
			if (at === null || at.reading === reading) return;
			if (reading) go(withShown(place, { ...at, reading }));
			else api.back();
		},

		// Starts a search of the space, a step of its own; typing on replaces.
		setQuery(text: string) {
			if (place.kind !== "space" && place.kind !== "search") return;
			const starts = place.query === "" && text !== "";
			go({ ...place, query: text, shown: null }, starts ? "push" : "replace");
		},
		showFact(fact: number | "new" | null) {
			const next = besides({ fact, view: { kind: "facts" } });
			if (next !== undefined) go(next, "replace");
		},
		// Where the user was before, as Go back takes them.
		back() {
			section.commands.run("navigation.back");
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
				if (shownOf(place)?.document === id) api.closeDocument();
			}),
		moveDocument: (id: number, to: string) =>
			attempt(() =>
				kb.request("kb.documents.move", {
					selection: { ids: [id] },
					space: to,
				}),
			),
		// Writes the summary again with the space's model, over the user's.
		regenerateSummary: (id: number) =>
			attempt(async () => {
				await kb.request("kb.document.update", { id, summary: null });
				await kb.request("kb.documents.retry", { selection: { ids: [id] } });
			}),
		retryDocument: (id: number) =>
			attempt(() =>
				kb.request("kb.documents.retry", { selection: { ids: [id] } }),
			),
		// Bulk actions on the ticked documents; the ticks clear after.
		moveTicked: (space: string, to: string) =>
			attempt(async () => {
				await kb.request("kb.documents.move", {
					selection: library.selection.of(space, library.filter()),
					space: to,
				});
				library.selection.clear();
			}),
		tagTicked: (space: string, tag: string, add: boolean) =>
			attempt(() =>
				kb.request("kb.documents.tag", {
					selection: library.selection.of(space, library.filter()),
					tag,
					add,
				}),
			),
		retryTicked: (space: string) =>
			attempt(async () => {
				await kb.request("kb.documents.retry", {
					selection: library.selection.of(space, library.filter()),
				});
				library.selection.clear();
			}),
		// The original in the system's app for it, or its web page.
		openOriginal: (id: number) =>
			attempt(async () => {
				const { url } = await kb.request("kb.document.open", { id });
				if (url !== null) window.open(url);
			}),
		revealOriginal: (id: number) =>
			attempt(() => kb.request("kb.document.reveal", { id })),
		downloadModel: (id: string) =>
			attempt(() => kb.request("kb.model.download", { id })),
		removeModel: (id: string) =>
			attempt(() => kb.request("kb.model.remove", { id })),
		setEngineDefault: (purpose: "ocr" | "text", engine: string | null) =>
			attempt(() => kb.request("kb.model.default", { purpose, engine })),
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
		uploadFiles: (space: string) =>
			attempt(() => kb.request("kb.pickFiles", { space })),
		pickFolder: async (): Promise<string | null> =>
			(await kb.request("kb.pickFolder", {})).path,
		// The files connectors, asked again, as the Add source menu opens.
		get drives() {
			return drives;
		},
		loadDrives,
		// Every folder of a drive, for its picker.
		driveFolders: async (connector: string): Promise<string[]> =>
			(await kb.request("kb.files.folders", { connector })).folders,
		// Shows the connector's card in Settings, to sign in.
		openConnector: (connector: string) =>
			section.openSettings("connectors", connector),
		scanFolder: (
			target: FolderTarget,
			subfolders: boolean,
			unchangedFor: number,
		): Promise<FolderScan> =>
			kb.request("kb.folder.scan", { ...target, subfolders, unchangedFor }),
		// Follows a folder, or a drive's folder, named by its own name or path.
		addFolder: (
			space: string,
			target: FolderTarget,
			mode: SyncMode,
			filter: SourceFilter,
		) =>
			attempt(async () => {
				const { source } = await kb.request("kb.source.add", {
					...target,
					name: folderName(target),
					space,
					mode,
					filter,
				});
				go(spacePlace(space, { kind: "source", source: source.id }));
			}),
		addUrl: (space: string, url: string) =>
			attempt(() => kb.request("kb.ingest.url", { space, url })),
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
		// A new filter, or a folder's new place.
		updateSource: (id: number, filter: SourceFilter, ref?: string) =>
			attempt(() =>
				kb.request("kb.source.update", {
					id,
					filter,
					...(ref === undefined ? {} : { ref }),
				}),
			),
		removeSource: (source: KbSource, documents: "keep" | "remove") =>
			attempt(async () => {
				await kb.request("kb.source.remove", { id: source.id, documents });
				go(spacePlace(source.space), "replace");
			}),
		syncSource: (id: number) =>
			attempt(() => kb.request("kb.source.sync", { id })),
		restoreSource: (id: number) =>
			attempt(() => kb.request("kb.source.restore", { id })),
		updateSpace: (space: string, patch: SpacePatch) =>
			attempt(() => kb.request("kb.space.update", { space, ...patch })),
		createSpace: (space: NewSpace) =>
			attempt(async () => {
				const made = await kb.request("kb.space.create", space);
				await loadSpaces();
				go(spacePlace(made.space.id));
			}),
		deleteSpace: (space: string) =>
			attempt(async () => {
				await kb.request("kb.space.delete", { space });
				go({ kind: "search", query: "", shown: null }, "replace");
			}),
		acceptSuggestions: (space: string, tags: readonly string[]) =>
			attempt(() =>
				kb.request("kb.suggestion.accept", { space, tags: [...tags] }),
			),
		dismissSuggestions: (space: string, tags: readonly string[]) =>
			attempt(() =>
				kb.request("kb.suggestion.dismiss", { space, tags: [...tags] }),
			),
		resetTags: (space: string) =>
			attempt(() => kb.request("kb.tags.reset", { space })),
		grant: (space: string, reader: string, granted: boolean) =>
			attempt(async () => {
				await kb.request("kb.grant", { space, reader, granted });
				await loadSpace();
			}),
		revoke: (space: string, plugin: string) =>
			attempt(async () => {
				await kb.request("kb.grant.revoke", { space, plugin });
				await loadSpace();
			}),
		answerAccess: (plugin: string, space: string, allow: boolean) =>
			attempt(() => kb.request("kb.access.answer", { plugin, space, allow })),
		// Files dropped on a space, read here since a page has no paths.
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
			library.dispose();
		},
	};
	// Paths sent to the section: yaa links, such as a recall card's in the
	// chat, and the places Go back and Go forward return to.
	section.links.watch((path) => {
		const link = knowledgeLink(path);
		if (link === undefined) return;
		if (link.kind === "place") go(link.place, "none");
		else if (link.kind === "document")
			void showDocument(link.document, link.page, "replace");
		else {
			void showDocument(link.document, null, "replace");
			void api.openOriginal(link.document);
		}
	});
	section.links.visit(placePath(start), { replace: true });

	return api;
};

export type Knowledge = ReturnType<typeof createKnowledge>;
