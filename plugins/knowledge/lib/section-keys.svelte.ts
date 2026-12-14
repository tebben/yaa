import { keyParts } from "@yaa/commands/key-chord";
import type { KbDocument } from "@yaa/contracts/kb";
import type { SectionContext } from "@yaa/plugin-api/ui";
import { SPACE_TABS, type SpaceTab } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// What the document commands act on: where a context menu opened, else the
// document previewed in a space's list, else the open document.
type DocumentTarget = Pick<KbDocument, "id" | "space">;

// How long a first Delete of ticked documents waits for the second.
const CONFIRM_MS = 4000;

// The section's commands, list keys and document menu (plugin.json). The
// search fields and the fact editor's title hand their elements here, so a
// key can focus them; the open space's Add menu and paste form are opened
// from here too.
export const registerSectionKeys = (
	section: SectionContext,
	knowledge: Knowledge,
) => {
	let searchField = $state<HTMLInputElement | undefined>(undefined);
	let spaceSearchField = $state<HTMLInputElement | undefined>(undefined);
	let factTitle = $state<HTMLInputElement | undefined>(undefined);
	let adding = $state(false);
	let pasting = $state(false);
	let confirmingDelete = $state(false);
	let confirmTimer: ReturnType<typeof setTimeout> | undefined;
	let menuTarget: DocumentTarget | undefined;
	const place = () => knowledge.place;
	const openSpace = () => (place().kind === "space" ? place() : undefined);
	const inDocuments = () => {
		const at = place();
		return (
			at.kind === "space" &&
			at.tab === "documents" &&
			knowledge.spaceQuery.trim() === ""
		);
	};
	const focusedDocument = (): DocumentTarget | undefined => {
		const id = knowledge.focused;
		return inDocuments()
			? knowledge.documents.find((document) => document.id === id)
			: undefined;
	};
	const documentTarget = (): DocumentTarget | undefined =>
		menuTarget ??
		focusedDocument() ??
		(place().kind === "document" ? knowledge.open?.document : undefined);

	const pickSpace = (
		label: string,
		from: string,
		accept: (space: string) => void,
	) =>
		section.pick({
			label,
			placeholder: "Move to space…",
			items: (query) =>
				knowledge.spaces
					.filter(
						(other) =>
							other.id !== from &&
							other.name.toLowerCase().includes(query.trim().toLowerCase()),
					)
					.map((other) => ({ id: other.id, label: other.name })),
			empty: () => "No other space",
			accept: (item) => accept(item.id),
		});

	// Moves the focus in a space's list by `step`, ticking the range when
	// `extend`.
	const moveFocus = (step: number, extend: boolean) => {
		const list = knowledge.documents;
		if (list.length === 0) return false;
		const at = list.findIndex((document) => document.id === knowledge.focused);
		const next =
			list[at === -1 ? 0 : Math.max(0, Math.min(list.length - 1, at + step))];
		if (next === undefined) return false;
		if (extend) {
			if (knowledge.focused !== undefined && !knowledge.selection.any)
				knowledge.selection.toggle(knowledge.focused);
			knowledge.selection.extend(next.id);
		}
		knowledge.focus(next.id);
		return true;
	};

	const deleteSelected = (space: string) => {
		if (!confirmingDelete) {
			confirmingDelete = true;
			clearTimeout(confirmTimer);
			confirmTimer = setTimeout(() => {
				confirmingDelete = false;
			}, CONFIRM_MS);
			return;
		}
		confirmingDelete = false;
		clearTimeout(confirmTimer);
		void knowledge.deleteSelected(space);
	};

	const openSelected = () => {
		const result = knowledge.result;
		if (knowledge.place.kind !== "search" || result === undefined) return;
		const fact = result.facts[knowledge.selected];
		if (fact !== undefined) {
			knowledge.go({ kind: "facts" });
			knowledge.edit(fact.fact.id);
			return;
		}
		const passage = result.passages[knowledge.selected - result.facts.length];
		if (passage !== undefined) knowledge.openDocument(passage.document.id);
	};

	const { commands } = section;
	commands.register("knowledge.search", () => {
		if (openSpace() !== undefined) {
			spaceSearchField?.focus();
			return;
		}
		knowledge.go({ kind: "search" });
		queueMicrotask(() => searchField?.focus());
	});
	const searchAll = () => {
		knowledge.go({ kind: "search" });
		queueMicrotask(() => searchField?.focus());
	};
	commands.register("knowledge.searchAll", searchAll);
	commands.register("knowledge.newFact", () => {
		knowledge.go({ kind: "facts" });
		knowledge.edit("new");
		queueMicrotask(() => factTitle?.focus());
	});
	commands.register("knowledge.addFiles", () => {
		const at = place();
		if (at.kind === "space") void knowledge.addFiles(at.space);
		else knowledge.go({ kind: "search" });
	});
	commands.register("knowledge.add", () => {
		if (openSpace() !== undefined) adding = true;
	});
	SPACE_TABS.forEach((tab: SpaceTab) => {
		commands.register(`knowledge.tab.${tab}`, () => {
			const at = place();
			if (at.kind !== "space") return;
			knowledge.setSpaceQuery("");
			knowledge.openSpace(at.space, tab);
		});
	});
	commands.register("knowledge.back", () => knowledge.back());
	commands.register("knowledge.delete", () => {
		const at = place();
		if (at.kind === "space" && knowledge.selection.any) {
			deleteSelected(at.space);
			return;
		}
		const target = documentTarget();
		if (target !== undefined) void knowledge.deleteDocument(target.id);
		const editing = knowledge.editing;
		if (
			(at.kind === "facts" || at.kind === "inbox") &&
			typeof editing === "number"
		) {
			void knowledge.deleteFact(editing);
			knowledge.edit(undefined);
		}
	});
	commands.register("knowledge.open", () => {
		const target = documentTarget();
		if (target !== undefined) knowledge.openDocument(target.id);
	});
	commands.register("knowledge.original", () => {
		const target = documentTarget();
		if (target !== undefined) void knowledge.openOriginal(target.id);
	});
	commands.register("knowledge.retry", () => {
		const target = documentTarget();
		if (target !== undefined) void knowledge.retryDocument(target.id);
	});
	commands.register("knowledge.move", () => {
		const target = documentTarget();
		if (target !== undefined)
			pickSpace("Move the document to a space", target.space, (space) => {
				void knowledge.moveDocument(target.id, space);
			});
	});
	commands.register("knowledge.tick", () => {
		const id = knowledge.focused;
		if (inDocuments() && id !== undefined) knowledge.selection.toggle(id);
	});
	commands.register("knowledge.selectAll", () => {
		if (inDocuments()) knowledge.selection.all();
	});
	commands.register("knowledge.extendDown", () => {
		if (inDocuments()) moveFocus(1, true);
	});
	commands.register("knowledge.extendUp", () => {
		if (inDocuments()) moveFocus(-1, true);
	});
	commands.register("knowledge.clear", () => {
		if (knowledge.selection.any) knowledge.selection.clear();
		else if (knowledge.focused !== undefined) knowledge.focus(undefined);
		else if (knowledge.spaceQuery !== "") knowledge.setSpaceQuery("");
	});
	section.list({
		enabled: () =>
			(knowledge.place.kind === "search" && knowledge.hits > 0) ||
			inDocuments(),
		next: () =>
			inDocuments()
				? moveFocus(1, false)
				: knowledge.select(knowledge.selected + 1),
		previous: () =>
			inDocuments()
				? moveFocus(-1, false)
				: knowledge.select(knowledge.selected - 1),
		first: () =>
			inDocuments()
				? moveFocus(-knowledge.documents.length, false)
				: knowledge.select(0),
		last: () =>
			inDocuments()
				? moveFocus(knowledge.documents.length, false)
				: knowledge.select(knowledge.hits - 1),
	});

	// The search field moves through the results with the arrows, and opens
	// the selected one with Enter, as the list keys do outside it.
	const searchKeys = (event: KeyboardEvent) => {
		const step =
			event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
		if (step !== 0 && knowledge.select(knowledge.selected + step)) {
			event.preventDefault();
		} else if (event.key === "Enter") {
			event.preventDefault();
			openSelected();
		}
	};

	return {
		searchKeys,
		// Whether the open space's Add menu is open, and its paste form.
		get adding() {
			return adding;
		},
		set adding(open: boolean) {
			adding = open;
		},
		get pasting() {
			return pasting;
		},
		set pasting(open: boolean) {
			pasting = open;
		},
		// Whether a Delete of the ticked documents waits for a second press.
		get confirmingDelete() {
			return confirmingDelete;
		},
		deleteSelected,
		// Tags the ticked documents of the space, or untags them, with a tag
		// picked: one the space has, or, to tag, a new one typed.
		pickTag(space: string, add: boolean) {
			const known = knowledge.facets.tags.map((tag) => tag.value);
			section.pick({
				label: add ? "Tag the selected documents" : "Untag them",
				placeholder: add ? "Tag with…" : "Take off the tag…",
				items: (query) => {
					const typed = query.trim();
					const found = known
						.filter((tag) => tag.toLowerCase().includes(typed.toLowerCase()))
						.map((tag) => ({ id: tag, label: tag }));
					return add && typed !== "" && !known.includes(typed)
						? [{ id: typed, label: `New tag “${typed}”` }, ...found]
						: found;
				},
				empty: () => (add ? "Type a tag" : "No tags here"),
				accept: (item) => void knowledge.tagSelected(space, item.id, add),
			});
		},
		// Moves the ticked documents of the space to one picked.
		pickSpace(space: string) {
			pickSpace("Move the selected documents to a space", space, (to) => {
				void knowledge.moveSelected(space, to);
			});
		},
		// The menu of a document's row or passage, whose commands act on it.
		documentMenu: (document: DocumentTarget) =>
			section.contextMenu("knowledge.document", {
				open: () => {
					menuTarget = { id: document.id, space: document.space };
				},
				close: () => {
					menuTarget = undefined;
				},
			}),
		// Search every space, as the drawer's field does.
		searchAll,
		// The first binding of a command, as key caps; none when unbound.
		keys: (command: string): string[] => {
			const [key] = commands.keysFor(command);
			return key === undefined ? [] : keyParts(key);
		},
		searchField: (element: HTMLInputElement) => {
			searchField = element;
		},
		spaceSearch: (element: HTMLInputElement) => {
			spaceSearchField = element;
		},
		factTitle: (element: HTMLInputElement) => {
			factTitle = element;
		},
	};
};

export type SectionKeys = ReturnType<typeof registerSectionKeys>;
