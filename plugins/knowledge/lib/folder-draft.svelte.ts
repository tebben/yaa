import { errorMessage } from "@yaa/contracts/errors";
import type { FolderScan, SyncMode } from "@yaa/contracts/kb";
import { startFilter } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

const SCAN_DELAY_MS = 300;

// The Add folder sheet's fields and what the folder holds, read again as
// the path or Subfolders changes.
export const createFolderDraft = (knowledge: Knowledge) => {
	let path = $state("");
	let mode = $state<SyncMode>("watch");
	let subfolders = $state(true);
	let scan = $state.raw<FolderScan | undefined>(undefined);
	let problem = $state<string | undefined>(undefined);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;

	const rescan = () => {
		clearTimeout(timer);
		scan = undefined;
		problem = undefined;
		const at = path.trim();
		if (at === "") return;
		timer = setTimeout(async () => {
			const mine = ++asked;
			try {
				const found = await knowledge.scanFolder(at, subfolders);
				if (mine === asked) scan = found;
			} catch (error) {
				if (mine === asked) problem = errorMessage(error);
			}
		}, SCAN_DELAY_MS);
	};

	return {
		get path() {
			return path;
		},
		set path(next: string) {
			path = next;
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
		get scan() {
			return scan;
		},
		get problem() {
			return problem;
		},
		async choose() {
			const picked = await knowledge.pickFolder();
			if (picked !== null) {
				path = picked;
				rescan();
			}
		},
		// Adds the folder; false when there is nothing to add yet.
		add(space: string): boolean {
			if (scan === undefined || scan.files === 0) return false;
			void knowledge.addFolder(space, path.trim(), mode, {
				...startFilter("folder"),
				subfolders,
			});
			return true;
		},
		dispose() {
			clearTimeout(timer);
		},
	};
};
