import { keyParts } from "@yaa/commands/key-chord";
import type { SectionContext } from "@yaa/plugin-api/ui";
import type { Knowledge } from "./knowledge.svelte.ts";

// The section's commands and list keys (plugin.json). The search field and
// the fact editor's title hand their elements here, so a key can focus them.
export const registerSectionKeys = (
	section: SectionContext,
	knowledge: Knowledge,
) => {
	let searchField = $state<HTMLInputElement | undefined>(undefined);
	let factTitle = $state<HTMLInputElement | undefined>(undefined);
	const spaceInView = () =>
		knowledge.place.kind === "space" ? knowledge.place.space : "work";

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
		if (place.kind === "document")
			void knowledge.deleteDocument(place.document);
		const editing = knowledge.editing;
		if (
			(place.kind === "facts" || place.kind === "inbox") &&
			typeof editing === "number"
		) {
			void knowledge.deleteFact(editing);
			knowledge.edit(undefined);
		}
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
