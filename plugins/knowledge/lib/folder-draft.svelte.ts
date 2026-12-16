import { errorMessage } from "@yaa/contracts/errors";
import { folderRef, parseFolderRef } from "@yaa/contracts/files";
import type {
	FolderScan,
	KbSource,
	SourceFilter,
	SyncMode,
} from "@yaa/contracts/kb";
import { type AfterIngestChoice, startFilter } from "../format.ts";
import type { FolderTarget, Knowledge } from "./knowledge.svelte.ts";

const SCAN_DELAY_MS = 300;
// How long a file stays unchanged before it is read, by default, when it
// moves or goes to the trash after ingest: an hour, so a note being typed
// on a phone is left alone.
const UNCHANGED_FOR = 60;
// How long a first press of Trash waits for the second.
const CONFIRM_MS = 4000;

// What the folder sheet adds or edits: a folder here, a drive's folder
// through its connector, or a source of either already followed.
export type FolderSheetFor =
	| { kind: "folder" }
	| { kind: "files"; connector: string }
	| { kind: "edit"; source: KbSource };

// The Add folder sheet's fields and what the folder holds, read again as
// the folder, Subfolders, After ingest or Unchanged for changes. A drive's
// files move to a folder beside it by default, named after it, until the
// user names another.
export const createFolderDraft = (knowledge: Knowledge, of: FolderSheetFor) => {
	const editing = of.kind === "edit" ? of.source : undefined;
	const filter = editing?.filter;
	const drive =
		of.kind === "files"
			? of.connector
			: editing?.kind === "files"
				? parseFolderRef(editing.ref).connector
				: undefined;
	const startPath =
		editing === undefined
			? ""
			: drive === undefined
				? editing.ref
				: parseFolderRef(editing.ref).folder;
	let path = $state(startPath);
	let mode = $state<SyncMode>(editing?.mode ?? "watch");
	let subfolders = $state(filter?.subfolders ?? drive === undefined);
	let after = $state<AfterIngestChoice>(
		filter?.afterIngest.action ?? (drive === undefined ? "keep" : "move"),
	);
	let moveTo = $state(
		filter?.afterIngest.action === "move" ? filter.afterIngest.to : "",
	);
	let movePicked = $state(filter?.afterIngest.action === "move");
	let unchangedFor = $state(
		filter === undefined || filter.unchangedFor === 0
			? UNCHANGED_FOR
			: filter.unchangedFor,
	);
	let armed = $state(false);
	let scan = $state.raw<FolderScan | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let armTimer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;

	const target = (): FolderTarget =>
		drive === undefined
			? { kind: "folder", ref: path.trim() }
			: { kind: "files", ref: folderRef(drive, path.trim()) };
	const waits = () => (after === "keep" ? 0 : unchangedFor);
	const rescan = () => {
		clearTimeout(timer);
		armed = false;
		scan = undefined;
		problem = undefined;
		if (path.trim() === "") return;
		timer = setTimeout(async () => {
			const mine = ++asked;
			try {
				const found = await knowledge.scanFolder(target(), subfolders, waits());
				if (mine === asked) scan = found;
			} catch (error) {
				if (mine === asked) problem = errorMessage(error);
			}
		}, SCAN_DELAY_MS);
	};
	if (startPath !== "") rescan();

	const chosenFilter = (): SourceFilter => ({
		...(filter ?? startFilter("folder")),
		subfolders,
		afterIngest:
			after === "move"
				? { action: "move", to: moveTo.trim() }
				: after === "trash"
					? { action: "trash" }
					: { action: "keep" },
		unchangedFor: waits(),
	});

	return {
		drive,
		editing: editing !== undefined,
		get path() {
			return path;
		},
		set path(next: string) {
			path = next;
			if (!movePicked && drive !== undefined && next.trim() !== "") {
				moveTo = `${next.trim().replace(/\/+$/, "")}-done`;
			}
			rescan();
		},
		get mode() {
			return mode;
		},
		set mode(next: SyncMode) {
			mode = next;
		},
		get subfolders() {
			return subfolders;
		},
		set subfolders(next: boolean) {
			subfolders = next;
			rescan();
		},
		get after() {
			return after;
		},
		set after(next: AfterIngestChoice) {
			after = next;
			rescan();
		},
		get moveTo() {
			return moveTo;
		},
		set moveTo(next: string) {
			moveTo = next;
			movePicked = true;
			armed = false;
		},
		get unchangedFor() {
			return unchangedFor;
		},
		set unchangedFor(next: number) {
			unchangedFor = next;
			rescan();
		},
		get scan() {
			return scan;
		},
		get problem() {
			return problem;
		},
		// Trash asks for a second press.
		get armed() {
			return armed;
		},
		// Whether there is something to add: files, and a folder to move to.
		get ready() {
			return (
				scan !== undefined &&
				(editing !== undefined || scan.files > 0) &&
				(after !== "move" || moveTo.trim() !== "")
			);
		},
		// Picks a folder of this computer for the folder or where files move.
		async chooseHere(field: "path" | "moveTo") {
			const picked = await knowledge.pickFolder();
			if (picked === null) return;
			if (field === "path") this.path = picked;
			else this.moveTo = picked;
		},
		// The drive's folders to pick from; undefined, with the problem
		// shown, when the drive could not list them.
		async driveFolders(): Promise<string[] | undefined> {
			if (drive === undefined) return undefined;
			try {
				return await knowledge.driveFolders(drive);
			} catch (error) {
				problem = errorMessage(error);
				return undefined;
			}
		},
		// Adds the folder, or saves the source; false while there is nothing
		// to add yet, or Trash waits for its second press.
		submit(space: string): boolean {
			if (!this.ready) return false;
			if (after === "trash" && !armed) {
				armed = true;
				clearTimeout(armTimer);
				armTimer = setTimeout(() => {
					armed = false;
				}, CONFIRM_MS);
				return false;
			}
			const at = target();
			if (editing === undefined) {
				void knowledge.addFolder(space, at, mode, chosenFilter());
			} else {
				void knowledge.updateSource(
					editing.id,
					chosenFilter(),
					at.ref === editing.ref ? undefined : at.ref,
				);
			}
			return true;
		},
		dispose() {
			clearTimeout(timer);
			clearTimeout(armTimer);
		},
	};
};

export type FolderDraft = ReturnType<typeof createFolderDraft>;
