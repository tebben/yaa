import { matchPaths } from "@yaa/commands/fuzzy-match";
import { errorMessage } from "@yaa/contracts/errors";
import type { IgnoredFiles } from "@yaa/contracts/worktree-files";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import { listedFiles } from "./quick-open-files.ts";
import { type FileToggles, fileToggles, readStored } from "./stored.ts";

const DEFAULT_TOGGLES: FileToggles = { hidden: true, ignored: false };

// The Go to file popup: what was typed, the files that match it, the
// selected one and the popup's keys. The toggles are kept per worktree. Call
// while the component sets up.
export const createQuickOpen = (overlay: OverlayContext) => {
	let text = $state("");
	let toggles = $state.raw(DEFAULT_TOGGLES);
	let selected = $state(0);
	// Undefined until git has listed them.
	let files = $state.raw<readonly string[]>();
	// The ignored files, read once the toggle first asks for them.
	let ignored = $state.raw<IgnoredFiles>();
	let problem = $state<string>();
	// Whether the user has toggled, which what was kept must not overwrite.
	let touched = false;
	let readingIgnored = false;
	let field: HTMLInputElement | undefined;

	const matches = $derived(
		files === undefined
			? []
			: matchPaths(
					text,
					listedFiles(files, ignored?.paths ?? [], toggles),
					(path) => path,
				),
	);

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};

	const readIgnored = () => {
		if (!toggles.ignored || readingIgnored) return;
		readingIgnored = true;
		overlay.git.ignoredFiles().then((listed) => {
			ignored = listed;
			selected = 0;
		}, fail);
	};

	overlay.git.files().then((listed) => {
		files = listed.files;
	}, fail);
	readStored(overlay.storage, "quickOpen", fileToggles, DEFAULT_TOGGLES).then(
		(kept) => {
			if (touched) return;
			toggles = kept;
			readIgnored();
		},
		fail,
	);

	const toggle = (name: keyof FileToggles) => {
		touched = true;
		toggles = { ...toggles, [name]: !toggles[name] };
		selected = 0;
		readIgnored();
		overlay.storage.set("quickOpen", toggles).catch(fail);
	};

	const move = (step: 1 | -1) => {
		const count = matches.length;
		if (count > 0) selected = (selected + step + count) % count;
	};

	// Closes the popup first, so the editor takes the focus it gets back.
	const open = (index: number = selected) => {
		const chosen = matches[index];
		if (chosen === undefined) return;
		overlay.close();
		overlay.openDocument({ target: { kind: "file", path: chosen.item } });
	};

	overlay.list({
		next: () => move(1),
		previous: () => move(-1),
		first: () => {
			if (matches.length > 0) selected = 0;
		},
		last: () => {
			if (matches.length > 0) selected = matches.length - 1;
		},
	});

	const commands: Record<string, () => void> = {
		// Its key again, while the popup is open, starts the query over.
		"editor.quickOpen": () => field?.select(),
		"editor.quickOpen.open": () => open(),
		"editor.quickOpen.hidden": () => toggle("hidden"),
		"editor.quickOpen.ignored": () => toggle("ignored"),
	};
	for (const [command, run] of Object.entries(commands)) {
		overlay.commands.register(command, run);
	}

	return {
		get text() {
			return text;
		},
		set text(next: string) {
			text = next;
			selected = 0;
		},
		get toggles() {
			return toggles;
		},
		toggle,
		get matches() {
			return matches;
		},
		get selected() {
			return selected;
		},
		// The selected file, when one matches.
		get path() {
			return matches[selected]?.item;
		},
		get listing() {
			return files === undefined;
		},
		// Not every ignored file is searched.
		get truncated() {
			return toggles.ignored && (ignored?.truncated ?? false);
		},
		get problem() {
			return problem;
		},
		select(index: number) {
			selected = index;
		},
		open,
		setField(element: HTMLInputElement | undefined) {
			field = element;
		},
	};
};

export type QuickOpenController = ReturnType<typeof createQuickOpen>;
