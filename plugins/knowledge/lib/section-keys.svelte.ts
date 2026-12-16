import { keyParts } from "@yaa/commands/key-chord";
import type { KbDocument } from "@yaa/contracts/kb";
import type { SectionContext } from "@yaa/plugin-api/ui";
import { driveFolderItems, lastPart } from "../format.ts";
import type { FolderSheetFor } from "./folder-draft.svelte.ts";
import type { Hit } from "./hits.ts";
import type { Drive, Knowledge, SourceOption } from "./knowledge.svelte.ts";

// What the document commands act on: where a context menu opened, else the
// open document, else the row the keys are on.
type DocumentTarget = Pick<KbDocument, "id" | "space">;

// A dialog over a space that adds to it: a folder or a drive's folder, or
// edits one followed; a followed source of issues and pull requests or of
// messages, pasted text, a web page.
export type SpaceSheet =
	| { kind: "folder"; of: FolderSheetFor }
	| { kind: "follow"; option: SourceOption }
	| { kind: "paste"; text: string }
	| { kind: "url" };

// How long a first Delete of ticked documents waits for the second.
const CONFIRM_MS = 4000;

// The section's commands, list keys and document menu (plugin.json). The
// search field and the viewer hand their parts here, so a key can reach
// them; the Upload and Add source menus and the sheets open from here too.
export const registerSectionKeys = (
	section: SectionContext,
	knowledge: Knowledge,
) => {
	const { library } = knowledge;
	let searchField = $state<HTMLInputElement | undefined>(undefined);
	let finding = $state(false);
	let sheet = $state<SpaceSheet | undefined>(undefined);
	let confirmingDelete = $state(false);
	let confirmTimer: ReturnType<typeof setTimeout> | undefined;
	let menuTarget: DocumentTarget | undefined;
	const place = () => knowledge.place;
	const openSpace = () => {
		const at = place();
		return at.kind === "space" ? at.space : undefined;
	};
	const shownId = () => {
		const at = place();
		return at.kind === "space" || at.kind === "search"
			? at.shown?.document
			: undefined;
	};
	const searching = () => {
		const at = place();
		return (at.kind === "space" || at.kind === "search") && at.query !== "";
	};
	// Whether the keys move through a space's table.
	const inTable = () => {
		const at = place();
		return at.kind === "space" && at.view.kind !== "facts" && !searching();
	};
	const documentTarget = (): DocumentTarget | undefined => {
		if (menuTarget !== undefined) return menuTarget;
		const open = knowledge.open?.document;
		if (open !== undefined && open.id === shownId()) return open;
		return library.documents.find((row) => row.id === library.focused);
	};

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

	// Moves the row the keys are on, onto the next page past the end, and
	// shows its document; ticks the range when `extend`.
	const moveRow = async (step: number, extend: boolean) => {
		const from = library.focused;
		const to = await library.step(step);
		if (to === undefined) return;
		if (extend) {
			if (from !== undefined && !library.selection.any)
				library.selection.toggle(from);
			library.selection.extend(to);
			return;
		}
		knowledge.showRow(to);
	};

	const showHit = (hit: Hit | undefined) => {
		if (hit === undefined) return;
		if (hit.kind === "fact") {
			knowledge.openSpace(hit.fact.fact.space, { kind: "facts" });
			knowledge.showFact(hit.fact.fact.id);
		} else {
			knowledge.showPassage(hit.passage.document.id, hit.passage.pageFrom);
		}
	};
	const moveHit = (index: number) => {
		library.pick(index);
		showHit(library.hits[library.hit]);
	};

	const deleteTicked = () => {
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
		library.deleteTicked();
	};

	const { commands } = section;
	commands.register("knowledge.search", () => {
		if (openSpace() === undefined) knowledge.openSearch();
		queueMicrotask(() => searchField?.focus());
	});
	commands.register("knowledge.searchAll", () => {
		knowledge.openSearch();
		queueMicrotask(() => searchField?.focus());
	});
	commands.register("knowledge.newFact", () => {
		const space = openSpace() ?? "work";
		knowledge.openSpace(space, { kind: "facts" });
		knowledge.showFact("new");
	});
	commands.register("knowledge.upload", () => {
		const space = openSpace();
		if (space !== undefined) void knowledge.uploadFiles(space);
	});
	commands.register("knowledge.back", () => knowledge.back());
	commands.register("knowledge.delete", () => {
		if (openSpace() !== undefined && library.selection.any) {
			deleteTicked();
			return;
		}
		const target = documentTarget();
		if (target !== undefined) void knowledge.deleteDocument(target.id);
	});
	// Enter shows the row's document, or reads the one shown.
	commands.register("knowledge.open", () => {
		if (searching()) {
			showHit(library.hits[library.hit]);
			return;
		}
		const row = library.focused;
		if (row !== undefined && row !== shownId()) knowledge.showRow(row);
		else if (shownId() !== undefined) knowledge.setReading(true);
	});
	commands.register("knowledge.reading", () => {
		if (shownId() !== undefined) knowledge.setReading(true);
	});
	commands.register("knowledge.details", () => {
		const at = place();
		if (at.kind === "space" || at.kind === "search")
			if (at.shown !== null) knowledge.setDetails(!at.shown.details);
	});
	commands.register("knowledge.find", () => {
		if (shownId() !== undefined) finding = true;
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
		const id = library.focused;
		if (inTable() && id !== undefined) library.selection.toggle(id);
	});
	commands.register("knowledge.selectAll", () => {
		if (inTable()) library.selection.all();
	});
	commands.register("knowledge.extendDown", () => {
		if (inTable()) void moveRow(1, true);
	});
	commands.register("knowledge.extendUp", () => {
		if (inTable()) void moveRow(-1, true);
	});
	// Esc steps back one thing at a time: reading mode, the viewer, the
	// ticks, then the search. The find bar takes its own Esc.
	commands.register("knowledge.clear", () => {
		const at = place();
		if (at.kind !== "space" && at.kind !== "search") return;
		if (at.shown?.reading === true) knowledge.setReading(false);
		else if (at.shown !== null) knowledge.closeDocument();
		else if (library.selection.any) library.selection.clear();
		else if (at.query !== "") knowledge.setQuery("");
	});
	section.list({
		enabled: () => inTable() || (searching() && library.hits.length > 0),
		next: () => (inTable() ? void moveRow(1, false) : moveHit(library.hit + 1)),
		previous: () =>
			inTable() ? void moveRow(-1, false) : moveHit(library.hit - 1),
		first: () =>
			inTable() ? void moveRow(-library.documents.length, false) : moveHit(0),
		last: () =>
			inTable()
				? void moveRow(library.documents.length, false)
				: moveHit(library.hits.length - 1),
	});

	return {
		// The search field moves through the results with the arrows, and
		// shows the one picked with Enter, as the list keys do outside it.
		searchKeys(event: KeyboardEvent) {
			const step =
				event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
			if (step !== 0 && library.hits.length > 0) {
				event.preventDefault();
				moveHit(library.hit + step);
			} else if (event.key === "Enter") {
				event.preventDefault();
				showHit(library.hits[library.hit]);
			} else if (event.key === "Escape") {
				event.preventDefault();
				knowledge.setQuery("");
				searchField?.blur();
			}
		},
		showHit,
		get finding() {
			return finding;
		},
		set finding(on: boolean) {
			finding = on;
		},
		// The sheet open over the space: Add folder, follow, paste, web page.
		get sheet() {
			return sheet;
		},
		set sheet(next: SpaceSheet | undefined) {
			sheet = next;
		},
		get confirmingDelete() {
			return confirmingDelete;
		},
		deleteTicked,
		// Picks what to follow, a project's issues or pull requests or a
		// messages channel, then opens its follow sheet.
		chooseSource(messages: boolean) {
			const space = openSpace();
			if (space === undefined) return;
			void knowledge.sourceOptions(space).then((options) => {
				const followed = new Set(
					knowledge
						.spaceSources(space)
						.map((source) => `${source.kind}:${source.ref}`),
				);
				const offered = options.filter(
					(option) =>
						(option.kind === "messages") === messages &&
						!followed.has(`${option.kind}:${option.ref}`),
				);
				section.pick({
					label: messages
						? "Follow a channel"
						: "Follow issues or pull requests",
					placeholder: messages ? "Channel…" : "Issues or pull requests…",
					items: (query) =>
						offered
							.filter((option) =>
								option.name.toLowerCase().includes(query.trim().toLowerCase()),
							)
							.map((option) => ({
								id: `${option.kind}:${option.ref}`,
								label: option.name,
							})),
					empty: () =>
						messages
							? "No channels. Connect Microsoft 365 in Connectors."
							: "No issue tracker. Set one up in the project's settings.",
					accept: (item) => {
						const option = offered.find(
							(one) => `${one.kind}:${one.ref}` === item.id,
						);
						if (option !== undefined) sheet = { kind: "follow", option };
					},
				});
			});
		},
		// Opens the sheet that adds a folder of the drive, or its card in
		// Settings when it is signed out.
		addDriveFolder(drive: Drive) {
			if (drive.signedIn) {
				sheet = { kind: "folder", of: { kind: "files", connector: drive.id } };
			} else knowledge.openConnector(drive.id);
		},
		// Picks one of a drive's folders by typing its path: every folder
		// that holds what was typed, those under what was typed first.
		pickDriveFolder(
			folders: readonly string[],
			accept: (folder: string) => void,
			closed: () => void,
		) {
			section.pick({
				label: "Choose a drive folder",
				placeholder: "/my-files/…",
				items: (query) =>
					driveFolderItems(folders, query).map((folder) => ({
						id: folder,
						label: lastPart(folder),
						detail: folder,
					})),
				empty: () => "No folder matches",
				accept: (item) => accept(item.id),
				closed,
			});
		},
		// Tags the ticked documents with a tag picked: one the space has, or
		// a new one typed.
		pickTag(space: string) {
			const known = knowledge.facets.tags.map((tag) => tag.value);
			section.pick({
				label: "Tag the selected documents",
				placeholder: "Tag with…",
				items: (query) => {
					const typed = query.trim();
					const found = known
						.filter((tag) => tag.toLowerCase().includes(typed.toLowerCase()))
						.map((tag) => ({ id: tag, label: tag }));
					return typed !== "" && !known.includes(typed)
						? [{ id: typed, label: `New tag “${typed}”` }, ...found]
						: found;
				},
				empty: () => "Type a tag",
				accept: (item) => void knowledge.tagTicked(space, item.id, true),
			});
		},
		// Tags one document with a tag picked or typed.
		pickDocumentTag(document: KbDocument) {
			const known = knowledge.facets.tags.map((tag) => tag.value);
			const has = document.tags.map((tag) => tag.name);
			section.pick({
				label: "Tag the document",
				placeholder: "Tag with…",
				items: (query) => {
					const typed = query.trim();
					const found = known
						.filter(
							(tag) =>
								!has.includes(tag) &&
								tag.toLowerCase().includes(typed.toLowerCase()),
						)
						.map((tag) => ({ id: tag, label: tag }));
					return typed !== "" && !known.includes(typed)
						? [{ id: typed, label: `New tag “${typed}”` }, ...found]
						: found;
				},
				empty: () => "Type a tag",
				accept: (item) =>
					void knowledge.updateDocument({
						id: document.id,
						tags: [...has, item.id],
					}),
			});
		},
		pickSpace(space: string) {
			pickSpace("Move the selected documents to a space", space, (to) => {
				void knowledge.moveTicked(space, to);
			});
		},
		moveDocument(document: DocumentTarget) {
			pickSpace("Move the document to a space", document.space, (to) => {
				void knowledge.moveDocument(document.id, to);
			});
		},
		// The menu of a document's row, whose commands act on it.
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
			const [key] = commands.keysFor(command);
			return key === undefined ? [] : keyParts(key);
		},
		searchField: (element: HTMLInputElement) => {
			searchField = element;
		},
	};
};

export type SectionKeys = ReturnType<typeof registerSectionKeys>;
