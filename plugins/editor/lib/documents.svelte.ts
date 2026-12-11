import type { Text } from "@codemirror/state";
import type { FileContent } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import { diskChange } from "./disk.ts";
import type { Draft } from "./stored.ts";
import { createTextDoc, type TextDoc } from "./text-doc.svelte.ts";

// How long typing has to pause before unsaved text is stored.
const DRAFT_DELAY_MS = 300;

// One open file. Without a text there is nothing to show, and `unreadable`
// says why.
export type Document = {
	text: TextDoc | undefined;
	unreadable: "binary" | "tooLarge" | "missing" | undefined;
	// Where the disk stands against the text: `changed` under unsaved text,
	// or `deleted`.
	disk: "same" | "changed" | "deleted" | "new";
};

// What the controller knows of a text beside what it shows: the version on
// disk it was made from, and the text when it matched, undefined when it
// never did. Undoing back to that text leaves nothing unsaved.
type Source = { version: string | null; saved: Text | undefined };

type DocumentsOptions = {
	panel: PanelContext;
	// A file was edited.
	edited(path: string): void;
	fail(reason: unknown): void;
};

// The files the editor holds: their text, what is unsaved, and keeping them
// in step with the disk.
export const createDocuments = ({ panel, edited, fail }: DocumentsOptions) => {
	const documents = new SvelteMap<string, Document>();
	const dirty = new SvelteSet<string>();
	const sources = new Map<string, Source>();
	// Unsaved text of files without a text: as restored, until they load.
	const drafts = new Map<string, Draft>();
	let timer: ReturnType<typeof setTimeout> | undefined;

	// One thing touches the disk at a time, so a read cannot see a write of
	// ours before the file knows it made it.
	let queue: Promise<unknown> = Promise.resolve();
	const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
		const result = queue.then(task);
		queue = result.catch(() => undefined);
		return result;
	};

	const unsaved = (): Draft[] => [
		...drafts.values(),
		...[...dirty].flatMap((path) => {
			const text = documents.get(path)?.text;
			const source = sources.get(path);
			return text === undefined || source === undefined
				? []
				: [{ path, text: text.value(), version: source.version }];
		}),
	];

	// Stores the unsaved text now, if a change is waiting to be.
	const flush = () => {
		if (timer === undefined) return;
		clearTimeout(timer);
		timer = undefined;
		const kept = unsaved();
		panel.storage
			.set("drafts", kept.length === 0 ? undefined : kept)
			.catch(fail);
	};
	const persist = () => {
		clearTimeout(timer);
		timer = setTimeout(flush, DRAFT_DELAY_MS);
	};

	const setDirty = (path: string, now: boolean) => {
		if (now) dirty.add(path);
		else dirty.delete(path);
		persist();
	};

	// A document that stays as it is stays the same object, so what follows it
	// does not run again each time the disk is checked.
	const set = (path: string, change: Partial<Document>) => {
		const document = documents.get(path);
		if (document === undefined) return;
		const next = { ...document, ...change };
		if (
			next.text !== document.text ||
			next.unreadable !== document.unreadable ||
			next.disk !== document.disk
		) {
			documents.set(path, next);
		}
	};

	// The file's text; `version` and `matches` say whether it is what the
	// disk has.
	const hold = (
		path: string,
		value: string,
		version: string | null,
		matches: boolean,
	) => {
		const text = createTextDoc(path, value);
		const source: Source = {
			version,
			saved: matches ? text.text : undefined,
		};
		sources.set(path, source);
		text.onChange((_changes, origin) => {
			// The controller's own changes, which have no origin, are the disk's.
			if (origin === undefined) return;
			setDirty(path, source.saved?.eq(text.text) !== true);
			edited(path);
		});
		documents.set(path, { text, unreadable: undefined, disk: "same" });
	};

	// Makes `value` the text, as an edit that can be undone, and what matches
	// the disk at `version`.
	const replace = (
		path: string,
		text: TextDoc,
		source: Source,
		value: string,
		version: string | null,
	) => {
		text.set(value);
		source.version = version;
		source.saved = text.text;
		setDirty(path, false);
	};

	// Takes the disk's text.
	const reload = (
		path: string,
		text: TextDoc,
		source: Source,
		disk: Extract<FileContent, { kind: "text" }>,
	) => {
		replace(path, text, source, disk.text, disk.version);
		set(path, { disk: "same" });
	};

	const read = (path: string) => panel.files.read(path);

	// Brings one file in step with the disk: loads it if it has no text yet.
	const refresh = async (path: string) => {
		const document = documents.get(path);
		if (document === undefined) return;
		const disk = await read(path);
		// Closed while this was reading.
		if (documents.get(path) === undefined) return;
		const { text } = documents.get(path) ?? document;
		const source = sources.get(path);
		if (text === undefined || source === undefined) {
			const draft = drafts.get(path);
			if (draft !== undefined) {
				drafts.delete(path);
				const matches = disk.kind === "text" && disk.text === draft.text;
				hold(path, draft.text, matches ? disk.version : draft.version, matches);
				setDirty(path, !matches);
				if (!matches) await refresh(path);
			} else if (disk.kind === "text") {
				hold(path, disk.text, disk.version, true);
			} else {
				set(path, { unreadable: disk.kind });
			}
			return;
		}
		const change = diskChange(
			{ version: source.version, dirty: dirty.has(path) },
			disk,
		);
		if (change === "reload" && disk.kind === "text") {
			reload(path, text, source, disk);
		} else if (change === "unreadable" && disk.kind !== "text") {
			sources.delete(path);
			documents.set(path, {
				text: undefined,
				unreadable: disk.kind,
				disk: "same",
			});
		} else if (change === "conflict") set(path, { disk: "changed" });
		else if (change === "deleted") set(path, { disk: "deleted" });
		else set(path, { disk: source.version === null ? "new" : "same" });
	};

	const write = async (path: string, overwrite: boolean) => {
		const document = documents.get(path);
		const source = sources.get(path);
		const text = document?.text;
		if (text === undefined || source === undefined) return false;
		const deleted = document?.disk === "deleted" || document?.disk === "new";
		if (!dirty.has(path) && !deleted && !overwrite) return true;
		// Typing during the write leaves the file unsaved.
		const saving = text.text;
		const value = text.value();
		const send = (version: string | null) =>
			panel.files.write(path, value, version);
		let result = await send(deleted ? null : source.version);
		if (result.kind === "changed" && overwrite) {
			result = await send(result.version);
		}
		if (result.kind === "changed") {
			set(path, { disk: result.version === null ? "deleted" : "changed" });
			return false;
		}
		source.version = result.version;
		source.saved = saving;
		set(path, { disk: "same" });
		setDirty(path, !saving.eq(text.text));
		return true;
	};

	const discard = (path: string) => {
		documents.delete(path);
		sources.delete(path);
		drafts.delete(path);
		setDirty(path, false);
	};

	return {
		get(path: string) {
			return documents.get(path);
		},
		isDirty(path: string) {
			return dirty.has(path);
		},
		// Takes the unsaved text kept from last time; its files are loaded when
		// they are opened.
		restore(kept: readonly Draft[]) {
			for (const draft of kept) {
				drafts.set(draft.path, draft);
				dirty.add(draft.path);
			}
		},
		// Loads the file, or checks the one already loaded against the disk.
		open(path: string): Promise<void> {
			if (!documents.has(path)) {
				documents.set(path, {
					text: undefined,
					unreadable: undefined,
					disk: "same",
				});
			}
			return inTurn(() => refresh(path));
		},
		// Makes an editable, empty document for a path that is not on disk: one
		// that never loaded, or one whose file went while nothing was unsaved.
		createMissing(path: string) {
			const document = documents.get(path);
			const source = sources.get(path);
			if (document?.unreadable === "missing") {
				hold(path, "", null, true);
			} else if (
				document?.disk === "deleted" &&
				!dirty.has(path) &&
				document.text !== undefined &&
				source !== undefined
			) {
				replace(path, document.text, source, "", null);
			} else return;
			set(path, { disk: "new" });
		},
		// Checks every loaded file against the disk.
		async sync(): Promise<void> {
			// Each takes its own turn, so one that fails stops no other.
			await Promise.all(
				[...documents.keys()].map((path) => inTurn(() => refresh(path))),
			);
		},
		// Saves unless the file changed on disk meanwhile, or, with
		// `overwrite`, even then. Resolves to whether the text is on disk.
		save(path: string, overwrite = false): Promise<boolean> {
			return inTurn(() => write(path, overwrite));
		},
		// Drops the unsaved text for what is on disk.
		revert(path: string): Promise<void> {
			discard(path);
			return this.open(path);
		},
		// Forgets the file, unsaved text and all.
		discard,
		// Stores what is waiting and lets the texts go.
		dispose() {
			flush();
			// A read still under way finds its file gone and makes no text.
			documents.clear();
		},
	};
};

export type Documents = ReturnType<typeof createDocuments>;
