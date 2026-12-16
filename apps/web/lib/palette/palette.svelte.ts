import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { keyParts } from "@yaa/commands/key-chord";
import { errorMessage } from "@yaa/contracts/errors";
import type { PaletteEntry } from "../commands/index.ts";
import type { PaletteItem, PaletteSource } from "./palette-source.ts";

type PaletteOptions = {
	// The commands to offer, in the context the palette opens in.
	commands(): readonly PaletteEntry[];
	keysFor(id: string): readonly string[];
	run(id: string): void;
};

// The command palette: what it picks from, what was typed, the items that
// match it and the selected one. It lists the commands, or the choices a
// command asks for. Its keys are commands too (default-keybindings.ts).
export const createPalette = ({ commands, keysFor, run }: PaletteOptions) => {
	let source = $state.raw<PaletteSource>();
	let query = $state("");
	let selected = $state(0);
	// Where focus was before, so closing gives it back.
	let returnFocus: HTMLElement | undefined;
	const items = $derived(source?.items(query) ?? []);
	// The rewrite under way, and why the last one failed.
	let rewriting = $state.raw<object>();
	let problem = $state<string>();
	const reset = () => {
		rewriting = undefined;
		problem = undefined;
	};
	const canRewrite = () =>
		source?.rewrite !== undefined &&
		rewriting === undefined &&
		(source.rewrite.auto === true || query.trim() !== "");

	// The palette matches a command's category and title together.
	const commandSource = (): PaletteSource => {
		const offered = commands();
		return {
			label: "Command palette",
			placeholder: "Type a command",
			items: (typed) =>
				fuzzyMatch(
					typed,
					offered,
					({ category, title }) => `${category ?? ""} ${title}`,
				).map(({ id, title, category }): PaletteItem => {
					const [key] = keysFor(id);
					return {
						id,
						label: title,
						...(category === undefined ? {} : { detail: category }),
						...(key === undefined ? {} : { keys: keyParts(key) }),
					};
				}),
			empty: () => "No matching commands",
			accept: ({ id }) => run(id),
		};
	};

	const showPreview = () => source?.preview?.show(items[selected]);

	const hide = () => {
		if (source === undefined) return;
		const closed = source;
		closed.preview?.end();
		source = undefined;
		reset();
		returnFocus?.focus();
		returnFocus = undefined;
		closed.closed?.();
	};

	// Replaces the typed text, which selects the first match.
	const type = (text: string) => {
		query = text;
		selected = 0;
		showPreview();
	};

	const rewrite = async () => {
		const step = source?.rewrite;
		if (step === undefined || !canRewrite()) return;
		// Stands for this call, until the step is left or typed in.
		const call = {};
		reset();
		rewriting = call;
		try {
			const text = await step.run(query);
			if (rewriting !== call) return;
			type(text);
			rewriting = undefined;
		} catch (error) {
			if (rewriting !== call) return;
			rewriting = undefined;
			problem = errorMessage(error);
		}
	};

	const pick = (next: PaletteSource) => {
		if (source === undefined) {
			const active = document.activeElement;
			returnFocus = active instanceof HTMLElement ? active : undefined;
		}
		source?.preview?.end();
		source = next;
		query = next.initialQuery ?? "";
		const initial = next.preview?.initial;
		selected = Math.max(
			items.findIndex(({ id }) => id === initial),
			0,
		);
		reset();
		showPreview();
		if (next.rewrite?.auto === true) void rewrite();
	};

	const move = (step: 1 | -1) => {
		const count = items.length;
		if (count === 0) return;
		selected = (selected + step + count) % count;
		showPreview();
	};

	return {
		get open() {
			return source !== undefined;
		},
		get source() {
			return source;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			type(text);
			// Typing drops a rewrite under way: its text is gone.
			reset();
		},
		get rewriting() {
			return rewriting !== undefined;
		},
		get problem() {
			return problem;
		},
		get canRewrite() {
			return canRewrite();
		},
		get canTurn() {
			return source?.turn !== undefined;
		},
		turn(side: "left" | "right" | "up" | "down") {
			source?.turn?.(side);
		},
		rewrite,
		get items(): readonly PaletteItem[] {
			return items;
		},
		get selected() {
			return selected;
		},
		show() {
			if (source === undefined) pick(commandSource());
		},
		pick,
		hide,
		next: () => move(1),
		previous: () => move(-1),
		first() {
			if (items.length === 0) return;
			selected = 0;
			showPreview();
		},
		last() {
			if (items.length === 0) return;
			selected = items.length - 1;
			showPreview();
		},
		halfPage(direction: 1 | -1) {
			const count = items.length;
			if (count === 0) return;
			selected = Math.min(Math.max(selected + direction * 6, 0), count - 1);
			showPreview();
		},
		select(index: number) {
			selected = index;
			showPreview();
		},
		// Closes first, so what the item does happens where the user was.
		runSelected() {
			const item = items[selected];
			const picked = source;
			const typed = query;
			hide();
			if (item !== undefined) picked?.accept(item, typed);
		},
	};
};

export type PaletteController = ReturnType<typeof createPalette>;
