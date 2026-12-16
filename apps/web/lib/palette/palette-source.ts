import type { WorktreeState } from "@yaa/contracts/worktree-state";

// One row the palette lists: a label, and optionally its first key and,
// on the right, a detail such as the command's category.
export type PaletteItem = {
	id: string;
	label: string;
	detail?: string;
	keys?: readonly string[];
	// A worktree state, drawn before the label as the left menu draws it.
	state?: WorktreeState;
	// Branch names and paths are set in the mono font.
	mono?: boolean;
	// A long label, such as a failure's message, takes a second line rather
	// than being cut off.
	wrap?: boolean;
};

// What the palette is picking from: the commands, or the steps of one, such
// as the branch a new worktree starts from.
export type PaletteSource = {
	// Names the dialog for screen readers.
	label: string;
	placeholder: string;
	// What the field starts with, such as a name made from an issue.
	initialQuery?: string;
	// Lines above the list, such as what finishing a worktree would lose.
	notes?: readonly string[];
	items(query: string): readonly PaletteItem[];
	// Shown when `items` is empty.
	empty(query: string): string;
	// Runs after the palette has closed and given focus back, so a command
	// runs where the user was, and may open the palette again.
	accept(item: PaletteItem, query: string): void;
	// For a step whose typed text can be rewritten before it is accepted,
	// such as generating a branch name from an issue; `label` says what into,
	// and `auto` runs it as soon as the step opens.
	rewrite?: {
		label: string;
		auto?: boolean;
		run(query: string): Promise<string>;
	};
	// For a step that shows its selection in the app before it is accepted,
	// such as a theme; the window is then not dimmed.
	preview?: {
		// The id of the item selected as the step opens; the first when left out.
		initial?: string;
		// Called with the selected item as it changes; undefined while nothing
		// matches.
		show(item: PaletteItem | undefined): void;
		// The step closed or gave way to another. Runs before `accept`.
		end(): void;
	};
	// The palette closed, picked or not, and gave focus back. Runs before
	// `accept`.
	closed?(): void;
	// For a step that places what is picked on a side: changes the side.
	turn?(side: "left" | "right" | "up" | "down"): void;
};
