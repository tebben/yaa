import type {
	DocumentFilter,
	DocumentSelection,
	KbDocument,
	SearchResult,
} from "@yaa/contracts/kb";
import type { KnowledgeBaseView } from "@yaa/plugin-api/ui";
import type { SpaceView } from "../format.ts";
import { PAGE_SIZE, pageCount } from "../table.ts";
import { createDocumentSelection } from "./document-selection.svelte.ts";
import { createFilters } from "./filters.svelte.ts";
import { hitsOf } from "./hits.ts";

const SEARCH_DELAY_MS = 120;
// How long a delete waits for Undo before it is sent.
export const UNDO_MS = 10_000;

// What a delete waiting for Undo takes.
type PendingDelete = {
	selection: DocumentSelection;
	count: number;
	ids: ReadonlySet<number>;
	timer: ReturnType<typeof setTimeout>;
};

// A space's table (docs/spec/16-knowledge-base.md, Knowledge section): one
// page of its documents at a time, as its view and filter chips narrow
// them, the row the keys are on, the rows ticked, and the search that
// replaces the table while it has a query. `spaces` limits a search of
// every space when the table is not a space's.
export const createLibrary = (
	kb: KnowledgeBaseView,
	attempt: (work: () => Promise<unknown>) => Promise<void>,
) => {
	let space = $state<string | undefined>(undefined);
	let view = $state<SpaceView>({ kind: "all" });
	let documents = $state.raw<KbDocument[]>([]);
	let total = $state(0);
	let page = $state(0);
	let focused = $state<number | undefined>(undefined);
	let query = $state("");
	let result = $state.raw<SearchResult | undefined>(undefined);
	let hit = $state(0);
	let pending = $state.raw<PendingDelete | undefined>(undefined);
	let loaded = 0;
	let searched = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	// The filter the table sends: its view's, then its chips'.
	const filter = (): DocumentFilter => ({
		...filters.filter(),
		...(view.kind === "source" ? { sources: [view.source] } : {}),
		...(view.kind === "uploads" ? { uploads: true as const } : {}),
	});

	const load = (at = page) =>
		attempt(async () => {
			const id = space;
			if (id === undefined || view.kind === "facts") {
				documents = [];
				total = 0;
				return;
			}
			const asked = ++loaded;
			const listed = await kb.request("kb.documents", {
				space: id,
				...filter(),
				offset: at * PAGE_SIZE,
				limit: PAGE_SIZE,
			});
			if (asked !== loaded) return;
			// A page past the end, as after a delete, steps back.
			if (listed.documents.length === 0 && at > 0 && listed.total > 0) {
				await load(pageCount(listed.total) - 1);
				return;
			}
			page = at;
			documents = listed.documents;
			total = listed.total;
		});

	const search = () =>
		attempt(async () => {
			const asked = ++searched;
			if (query.trim() === "") {
				result = undefined;
				return;
			}
			const found = await kb.request("kb.search", {
				query,
				limit: 50,
				...filter(),
				...(space === undefined ? {} : { spaces: [space] }),
			});
			if (asked !== searched) return;
			result = found;
			hit = 0;
		});

	const selection = createDocumentSelection(() =>
		documents.map((document) => document.id),
	);
	const filters = createFilters(() => {
		selection.clear();
		void load(0);
		void search();
	});

	// Sends the delete waiting for Undo now.
	const flush = () => {
		const waiting = pending;
		if (waiting === undefined) return;
		clearTimeout(waiting.timer);
		pending = undefined;
		void attempt(() =>
			kb.request("kb.documents.delete", { selection: waiting.selection }),
		);
	};

	return {
		get space() {
			return space;
		},
		get view() {
			return view;
		},
		// Shows the space's view, from its first page; filters, ticks and
		// the search stay while the view stays.
		show(next: string | undefined, nextView: SpaceView) {
			const same =
				next === space && JSON.stringify(nextView) === JSON.stringify(view);
			if (same) return;
			flush();
			if (next !== space) {
				query = "";
				result = undefined;
			}
			space = next;
			view = nextView;
			filters.reset();
			selection.clear();
			focused = undefined;
			documents = [];
			total = 0;
			void load(0);
		},
		reload: () => load(),
		get documents() {
			return pending === undefined
				? documents
				: documents.filter((document) => !pending?.ids.has(document.id));
		},
		get total() {
			return total;
		},
		get page() {
			return page;
		},
		get pages() {
			return pageCount(total);
		},
		turn(step: number) {
			const next = Math.max(0, Math.min(pageCount(total) - 1, page + step));
			if (next !== page) void load(next);
		},
		filters,
		selection,
		filter,
		get focused() {
			return focused;
		},
		focus(id: number | undefined) {
			focused = id;
		},
		// The row `step` rows from the focused one, onto the next or the
		// previous page past the ends.
		async step(step: number): Promise<number | undefined> {
			const rows = documents;
			const at = rows.findIndex((document) => document.id === focused);
			const next = at === -1 ? (step > 0 ? 0 : rows.length - 1) : at + step;
			if (next >= rows.length && page < pageCount(total) - 1) {
				await load(page + 1);
				focused = documents[0]?.id;
			} else if (next < 0 && page > 0) {
				await load(page - 1);
				focused = documents.at(-1)?.id;
			} else {
				focused = rows[Math.max(0, Math.min(rows.length - 1, next))]?.id;
			}
			return focused;
		},
		get query() {
			return query;
		},
		setQuery(text: string) {
			query = text;
			clearTimeout(timer);
			timer = setTimeout(() => void search(), SEARCH_DELAY_MS);
		},
		get result() {
			return result;
		},
		get hits() {
			return hitsOf(result);
		},
		// The result the keys are on.
		get hit() {
			return hit;
		},
		pick(index: number) {
			hit = Math.max(0, Math.min(hitsOf(result).length - 1, index));
		},
		// Deletes the ticked documents after UNDO_MS, unless undone first;
		// they leave the table at once.
		deleteTicked() {
			const id = space;
			if (id === undefined) return;
			flush();
			const ticked = selection.of(id, filter());
			const ids = new Set(
				"ids" in ticked ? ticked.ids : documents.map((document) => document.id),
			);
			pending = {
				selection: ticked,
				count: selection.count(total),
				ids,
				timer: setTimeout(flush, UNDO_MS),
			};
			selection.clear();
		},
		get pendingDelete() {
			return pending?.count;
		},
		undoDelete() {
			if (pending !== undefined) clearTimeout(pending.timer);
			pending = undefined;
		},
		dispose() {
			clearTimeout(timer);
			flush();
		},
	};
};

export type Library = ReturnType<typeof createLibrary>;
