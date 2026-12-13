import { keyParts } from "@yaa/commands/key-chord";
import type { KbDocument } from "@yaa/contracts/kb";
import type { SectionContext } from "@yaa/plugin-api/ui";
import type { Knowledge } from "./knowledge.svelte.ts";

// What the document commands act on: where a context menu opened, else the
// open document.
type DocumentTarget = Pick<KbDocument, "id" | "space">;

// The section's commands, list keys and document menu (plugin.json). The
// search field and the fact editor's title hand their elements here, so a
// key can focus them.
export const registerSectionKeys = (
	section: SectionContext,
	knowledge: Knowledge,
) => {
	let searchField = $state<HTMLInputElement | undefined>(undefined);
	let factTitle = $state<HTMLInputElement | undefined>(undefined);
	let menuTarget: DocumentTarget | undefined;
	const spaceInView = () =>
		knowledge.place.kind === "space" ? knowledge.place.space : "work";
	const documentTarget = (): DocumentTarget | undefined =>
		menuTarget ??
		(knowledge.place.kind === "document"
			? knowledge.open?.document
			: undefined);

	const moveDocument = ({ id, space }: DocumentTarget) =>
		section.pick({
			label: "Move the document to a space",
			placeholder: "Move to space…",
			items: (query) =>
				knowledge.spaces
					.filter(
						(other) =>
							other.id !== space &&
							other.name.toLowerCase().includes(query.trim().toLowerCase()),
					)
					.map((other) => ({ id: other.id, label: other.name })),
			empty: () => "No other space",
			accept: (item) => void knowledge.updateDocument({ id, space: item.id }),
		});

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

	section.commands.register("knowledge.search", () => {
		knowledge.go({ kind: "search" });
		queueMicrotask(() => searchField?.focus());
	});
	section.commands.register("knowledge.newFact", () => {
		knowledge.go({ kind: "facts" });
		knowledge.edit("new");
		queueMicrotask(() => factTitle?.focus());
	});
	section.commands.register("knowledge.addFiles", () => {
		void knowledge.addFiles(spaceInView());
	});
	section.commands.register("knowledge.back", () => knowledge.back());
	section.commands.register("knowledge.delete", () => {
		const place = knowledge.place;
		const target = documentTarget();
		if (target !== undefined) void knowledge.deleteDocument(target.id);
		const editing = knowledge.editing;
		if (
			(place.kind === "facts" || place.kind === "inbox") &&
			typeof editing === "number"
		) {
			void knowledge.deleteFact(editing);
			knowledge.edit(undefined);
		}
	});
	section.commands.register("knowledge.open", () => {
		const target = documentTarget();
		if (target !== undefined) knowledge.openDocument(target.id);
	});
	section.commands.register("knowledge.retry", () => {
		const target = documentTarget();
		if (target !== undefined) void knowledge.retryDocument(target.id);
	});
	section.commands.register("knowledge.move", () => {
		const target = documentTarget();
		if (target !== undefined) moveDocument(target);
	});
	section.list({
		enabled: () => knowledge.place.kind === "search" && knowledge.hits > 0,
		next: () => knowledge.select(knowledge.selected + 1),
		previous: () => knowledge.select(knowledge.selected - 1),
		first: () => knowledge.select(0),
		last: () => knowledge.select(knowledge.hits - 1),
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
		// The first binding of a command, as key caps; none when unbound.
		keys: (command: string): string[] => {
			const [key] = section.commands.keysFor(command);
			return key === undefined ? [] : keyParts(key);
		},
		searchField: (element: HTMLInputElement) => {
			searchField = element;
		},
		factTitle: (element: HTMLInputElement) => {
			factTitle = element;
		},
	};
};

export type SectionKeys = ReturnType<typeof registerSectionKeys>;
