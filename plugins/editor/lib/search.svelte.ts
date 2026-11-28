import type { TextSearchResult } from "@yaa/contracts/text-search";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import { onDestroy, tick } from "svelte";
import { editorProtocol, type SearchToggles } from "../protocol.ts";
import { indexOfPlace, type MatchPlace } from "./search-rows.ts";

// How long typing rests before a search starts.
const DEBOUNCE_MS = 150;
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

const describe = (reason: unknown) =>
	reason instanceof Error ? reason.message : String(reason);

// The search popup: the query and toggles, the search they run, the selected
// match and the popup's keys. All three are kept per worktree. Call while the
// component sets up.
export const createSearch = (overlay: OverlayContext) => {
	const server = overlay.backend(editorProtocol);
	const worktree = overlay.worktree.id;
	let text = $state("");
	let toggles = $state.raw(DEFAULT_TOGGLES);
	let results = $state.raw<Results>();
	let selected = $state(0);
	// The kept place, to select once its search answers.
	let wanted: MatchPlace | null = null;
	// The latest search sent; the answers of earlier ones are stale.
	let latest = 0;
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
	};

	const search = () => {
		clearTimeout(timer);
		latest += 1;
		const sent = latest;
		if (text === "") {
			results = undefined;
			return;
		}
		server.request("search", { worktree, query: { text, ...toggles } }).then(
			(answer) => {
				if (sent !== latest || answer.kind === "superseded") return;
				show(answer);
				selected =
					answer.kind === "matches" ? indexOfPlace(answer.matches, wanted) : 0;
				wanted = null;
			},
			(reason: unknown) => {
				if (sent !== latest) return;
				show({ kind: "failed", message: describe(reason) });
			},
		);
	};

	const change = () => {
		touched = true;
		wanted = null;
	};

	server.request("restoreSearch", { worktree }).then(
		({ search: kept }) => {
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
			results = { kind: "failed", message: describe(reason) };
		},
	);

	const keep = () => {
		if (!back) return;
		const place = match ? { path: match.path, line: match.line } : wanted;
		server
			.request("saveSearch", {
				worktree,
				search: { text, toggles, selected: place },
			})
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

	const commands: Record<string, () => void> = {
		// Its key again, while the popup is open, starts the query over.
		"editor.search": () => field?.select(),
		"editor.search.next": () => move(1),
		"editor.search.previous": () => move(-1),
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
		// The selected match, when there is one.
		get match() {
			return match;
		},
		select(index: number) {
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
