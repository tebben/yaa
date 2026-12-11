import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
	type ConflictBlock,
	conflictText,
	parseConflicts,
	resolveRequest,
} from "@yaa/contracts/conflicts";
import type { GitRun, RepoState } from "@yaa/contracts/git";
import type { FileContent, GitChange } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import { blockAt, type Take } from "./merge-edit.ts";
import {
	conflictMarks,
	showConflicts,
	takeConflict,
} from "./merge-marks.svelte.ts";
import { liveText, type TextDoc } from "./text-doc.svelte.ts";

// A conflicted file as git has it: the sides' texts, which a side without a
// version of the file or one that cannot be shown leaves out.
export type Conflicted = {
	path: string;
	sides: RepoState["sides"];
	// Undefined once the file is no longer conflicted.
	change: GitChange | undefined;
	texts: Record<"base" | "current" | "incoming", string | undefined>;
};

type MergeOptions = {
	panel: PanelContext;
	// The conflicted file on screen.
	path: () => string | undefined;
	// The file's text as the editor holds it, the editor for files, and the
	// text that one shows.
	text: () => TextDoc | undefined;
	view: () => EditorView | undefined;
	shown: () => TextDoc | undefined;
	save: (path: string) => Promise<boolean>;
	fail: (reason: unknown) => void;
};

const textOf = (content: FileContent) =>
	content.kind === "text" ? content.text : undefined;

// The merge view: both sides of the file on screen above its text, in which
// the conflicts are settled. Call while the component sets up.
export const createMerge = ({
	panel,
	path,
	text,
	view,
	shown,
	save,
	fail,
}: MergeOptions) => {
	let file = $state.raw<Conflicted>();
	// The conflict the cursor is at or before.
	let at = $state(0);
	let base = $state(false);
	let busy = $state(false);
	let chat: string | undefined;
	panel.agents.watchActive((sessionId) => {
		chat = sessionId;
	}, fail);
	let generation = 0;
	// The checkout's state as last read, for what the agent is told. Beside
	// `file`, which a fetch must not change.
	let state: RepoState | undefined;

	const load = async () => {
		const wanted = untrack(path);
		const revision = ++generation;
		if (wanted === undefined) {
			file = undefined;
			return;
		}
		try {
			const [changes, found, ...texts] = await Promise.all([
				panel.git.changes(),
				panel.git.state(),
				panel.git.read("base", wanted),
				panel.git.read("current", wanted),
				panel.git.read("incoming", wanted),
			]);
			if (revision !== generation) return;
			const [from, current, incoming] = texts.map(textOf);
			state = found;
			const next: Conflicted = {
				path: wanted,
				sides: found.sides,
				change: changes.find(
					(change) => change.path === wanted && change.unstaged === "unmerged",
				),
				texts: { base: from, current, incoming },
			};
			// An unchanged one keeps the panes as they are scrolled.
			if (JSON.stringify(next) !== JSON.stringify(untrack(() => file))) {
				file = next;
			}
		} catch (error) {
			if (revision === generation) fail(error);
		}
	};
	$effect(() => {
		path();
		untrack(() => void load());
	});

	// The conflicted file's text while the merge view has it on screen, read
	// anew as it changes.
	const live = $derived.by(() => {
		const doc = text();
		return path() !== undefined && file?.path === path() && doc !== undefined
			? liveText(doc)
			: undefined;
	});
	const lines = $derived(live?.().split("\n") ?? []);
	const blocks = $derived<ConflictBlock[]>(parseConflicts(lines));

	// The editor while it shows the conflicted file's text.
	const editing = () => {
		const on = view();
		return on !== undefined && live !== undefined && shown() === text()
			? on
			: undefined;
	};

	const take = (index: number, which: Take) => {
		const on = editing();
		if (on !== undefined) takeConflict(on, index, which);
	};

	const reveal = (index: number) => {
		const block = blocks[index];
		const on = editing();
		if (block === undefined || on === undefined) return;
		at = index;
		const { from } = on.state.doc.line(block.start);
		on.dispatch({
			selection: { anchor: from },
			effects: EditorView.scrollIntoView(from, { y: "center" }),
		});
		on.focus();
	};

	// The buttons over each conflict, and its colours, while the merge view
	// shows the text.
	$effect(() => {
		const on = view();
		// Read, so this runs again when the editor shows another text.
		shown();
		if (on === undefined) return;
		const sides = editing() === undefined ? undefined : file?.sides;
		on.dispatch({
			effects: showConflicts.of(
				sides && { current: sides.current, incoming: sides.incoming },
			),
		});
	});

	// What the editor for files has for the merge view.
	const extension: Extension = [
		conflictMarks,
		EditorView.updateListener.of((update) => {
			if (!update.selectionSet || update.view !== untrack(editing)) return;
			const { doc, selection } = update.state;
			at = Math.max(
				blockAt(
					untrack(() => blocks),
					doc.lineAt(selection.main.head).number,
				),
				0,
			);
		}),
	];

	const run = async (action: GitRun) => {
		busy = true;
		try {
			await panel.git.run(action);
			await load();
		} catch (error) {
			fail(error);
		} finally {
			busy = false;
		}
	};

	const index = () => Math.min(at, Math.max(blocks.length - 1, 0));

	return {
		extension,
		get file() {
			return file !== undefined && file.path === path() ? file : undefined;
		},
		get count() {
			return blocks.length;
		},
		get at() {
			return index();
		},
		get blocks() {
			return blocks;
		},
		// The file's lines, which the side panes find their conflicts by.
		lines: () => lines,
		// Whether there is a text to settle conflicts in: both sides have one.
		get mergeable() {
			return (
				file?.texts.current !== undefined && file.texts.incoming !== undefined
			);
		},
		get note() {
			return file?.change && conflictText(file.change.conflict, file.sides);
		},
		get busy() {
			return busy;
		},
		// Whether what both sides started from shows too.
		get base() {
			return base;
		},
		toggleBase() {
			base = !base;
		},
		reload: () => void load(),
		next: () => reveal((index() + 1) % Math.max(blocks.length, 1)),
		previous: () =>
			reveal((index() + blocks.length - 1) % Math.max(blocks.length, 1)),
		take: (which: Take) => take(index(), which),
		// Saves the text and marks the file resolved, which core refuses while
		// it holds markers.
		async resolve(): Promise<void> {
			const wanted = path();
			if (wanted === undefined || !(await save(wanted))) return;
			await run({ kind: "resolve", path: wanted, take: "file" });
		},
		// Settles a conflict with one side's file, or its absence.
		keepSide(side: "current" | "incoming") {
			const wanted = path();
			if (wanted !== undefined) {
				void run({ kind: "resolve", path: wanted, take: side });
			}
		},
		async askAgent() {
			const shown = file;
			if (shown?.change === undefined || state === undefined) return;
			if (chat === undefined) {
				fail(new Error("Start a chat to resolve conflicts with an agent"));
				return;
			}
			await panel.agents
				.prompt(chat, resolveRequest(state, [shown.change]), [])
				.catch(fail);
		},
	};
};

export type Merge = ReturnType<typeof createMerge>;
