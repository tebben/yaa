import { errorMessage } from "@yaa/contracts/errors";
import type { TextMatch, TextSearchResult } from "@yaa/contracts/text-search";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import { onDestroy, tick } from "svelte";
import type { Previewed } from "./file-preview.svelte.ts";
import { indexOfPlace, type MatchPlace } from "./search-rows.ts";
import { readStored, type SearchToggles, searchMemory } from "./stored.ts";

// How long typing rests before a search starts.
const DEBOUNCE_MS = 50;
// How long the popup rests before what it shows is kept.
const KEEP_MS = 300;

const DEFAULT_TOGGLES: SearchToggles = {
	matchCase: false,
	wholeWord: false,
	regex: false,
	hidden: true,
	ignored: false,
};

// What stands in the results: the last search's answer, or why it failed.
type Results =
	| Exclude<TextSearchResult, { kind: "superseded" }>
	| { kind: "failed"; message: string };

// The selected match's file, with every match of it marked and the selected
// line centred.
const searchPreview = (
	matches: readonly TextMatch[],
	selected: TextMatch | undefined,
	search: number,
): Previewed | undefined => {
	if (selected === undefined) return undefined;
	const { path, line, column, length } = selected;
	const marks = matches
		.filter((match) => match.path === path)
		.flatMap((match) => {
			const current = match.line === line;
			const marked: editor.IModelDeltaDecoration[] = match.ranges.map(
				({ start, end }) => ({
					range: {
						startLineNumber: match.line,
						startColumn: start + 1,
						endLineNumber: match.line,
						endColumn: end + 1,
					},
					options: {
						inlineClassName: current ? "search-match selected" : "search-match",
					},
				}),
			);
			if (current) {
				marked.push({
					range: {
						startLineNumber: line,
						startColumn: 1,
						endLineNumber: line,
						endColumn: 1,
					},
					options: { isWholeLine: true, className: "search-line" },
				});
			}
			return marked;
		});
	return {
		path,
		// A new search reads the file anew; its batches and answer do not.
		version: search,
		marks,
		reveal: {
			startLineNumber: line,
			startColumn: column,
			endLineNumber: line,
			endColumn: column + length,
		},
	};
};

// The search popup: the query and toggles, the search they run, the selected
// match and the popup's keys. All three are kept per worktree. Call while the
// component sets up.
export const createSearch = (overlay: OverlayContext) => {
	let text = $state("");
	let toggles = $state.raw(DEFAULT_TOGGLES);
	let results = $state.raw<Results>();
	let selected = $state(0);
	// The search the results are of.
	let shown = $state(0);
	// The kept place, to select once its search answers.
	let wanted: MatchPlace | null = null;
	// The latest search sent; the answers of earlier ones are stale.
	let latest = 0;
	// The matches the latest search has streamed in so far, which the first
	// batch starts afresh, and whether the user moved the selection since.
	let streamed: TextMatch[] = [];
	let moved = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Whether the user has typed or toggled, which what was kept must not
	// overwrite, and whether it is back, so it is not overwritten in turn.
	let touched = false;
	let back = false;
	let field: HTMLInputElement | undefined;
	let list: HTMLElement | undefined;

	const matches = $derived(results?.kind === "matches" ? results.matches : []);
	const match = $derived(matches[selected]);

	// Puts a search's outcome up. One without matches takes the list away, so
	// the query gets its focus back first.
	const show = (next: Results) => {
		const listed = next.kind === "matches" && next.matches.length > 0;
		if (!listed && document.activeElement === list) field?.focus();
		results = next;
		shown = latest;
	};

	const search = () => {
		clearTimeout(timer);
		latest += 1;
		const sent = latest;
		if (text === "") {
			results = undefined;
			return;
		}
		streamed = [];
		moved = false;
		// The old results stay up until the first matches of this search come.
		const stream = (batch: TextMatch[]) => {
			if (sent !== latest) return;
			const first = streamed.length === 0;
			streamed = [...streamed, ...batch];
			show({ kind: "matches", matches: streamed, truncated: false });
			if (first) selected = indexOfPlace(streamed, wanted);
		};
		overlay.search.text({ text, ...toggles }, stream).then(
			(answer) => {
				if (sent !== latest || answer.kind === "superseded") return;
				// The answer is sorted: the selection follows the match the user
				// moved to, and otherwise starts at the first or the kept one.
				const place = moved && match ? match : wanted;
				show(answer);
				selected =
					answer.kind === "matches" ? indexOfPlace(answer.matches, place) : 0;
				wanted = null;
			},
			(reason: unknown) => {
				if (sent !== latest) return;
				show({ kind: "failed", message: errorMessage(reason) });
			},
		);
	};

	const change = () => {
		touched = true;
		wanted = null;
	};

	readStored(overlay.storage, "search", searchMemory.nullable(), null).then(
		(kept) => {
			back = true;
			if (kept === null || touched) return;
			text = kept.text;
			toggles = kept.toggles;
			wanted = kept.selected;
			search();
			// Selected, so typing replaces it.
			void tick().then(() => field?.select());
		},
		(reason: unknown) => {
			results = { kind: "failed", message: errorMessage(reason) };
		},
	);

	const keep = () => {
		if (!back) return;
		const place = match ? { path: match.path, line: match.line } : wanted;
		overlay.storage
			.set("search", { text, toggles, selected: place })
			// Often sent as the popup closes, so there is nowhere to show it.
			.catch((reason: unknown) => {
				console.warn("The search could not be kept", reason);
			});
	};

	// Kept as it changes, so a reload with the popup open loses nothing.
	$effect(() => {
		void [text, toggles, match];
		const resting = setTimeout(keep, KEEP_MS);
		return () => clearTimeout(resting);
	});

	onDestroy(() => {
		clearTimeout(timer);
		latest += 1;
		keep();
	});

	const move = (step: 1 | -1) => {
		const count = matches.length;
		moved = true;
		if (count > 0) selected = (selected + step + count) % count;
	};

	// Closes the popup first, so the editor takes the focus it gets back.
	const open = (index: number = selected) => {
		const chosen = matches[index];
		if (chosen === undefined) return;
		selected = index;
		const { path, line, column, length } = chosen;
		overlay.close();
		overlay.openDocument({
			target: { kind: "file", path },
			at: { line, column, length },
			keep: true,
		});
	};

	const toggle = (name: keyof SearchToggles) => {
		change();
		toggles = { ...toggles, [name]: !toggles[name] };
		search();
	};

	overlay.list({
		next: () => move(1),
		previous: () => move(-1),
		first: () => {
			moved = true;
			if (matches.length > 0) selected = 0;
		},
		last: () => {
			moved = true;
			if (matches.length > 0) selected = matches.length - 1;
		},
	});

	const commands: Record<string, () => void> = {
		// Its key again, while the popup is open, starts the query over.
		"editor.search": () => field?.select(),
		"editor.search.open": () => open(),
		"editor.search.toMatches": () => {
			if (matches.length > 0) list?.focus();
		},
		"editor.search.toQuery": () => field?.focus(),
		"editor.search.matchCase": () => toggle("matchCase"),
		"editor.search.wholeWord": () => toggle("wholeWord"),
		"editor.search.regex": () => toggle("regex"),
		"editor.search.hidden": () => toggle("hidden"),
		"editor.search.ignored": () => toggle("ignored"),
	};
	for (const [command, run] of Object.entries(commands)) {
		overlay.commands.register(command, run);
	}

	return {
		get text() {
			return text;
		},
		set text(next: string) {
			change();
			text = next;
			clearTimeout(timer);
			if (next === "") search();
			else timer = setTimeout(search, DEBOUNCE_MS);
		},
		get toggles() {
			return toggles;
		},
		toggle,
		get results() {
			return results;
		},
		get matches() {
			return matches;
		},
		get selected() {
			return selected;
		},
		// What the preview shows: the selected match, when there is one.
		get previewed() {
			return searchPreview(matches, match, shown);
		},
		select(index: number) {
			moved = true;
			selected = index;
		},
		open,
		setField(element: HTMLInputElement | undefined) {
			field = element;
		},
		// The list of matches, which takes focus so plain keys move through it.
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};

export type SearchController = ReturnType<typeof createSearch>;
