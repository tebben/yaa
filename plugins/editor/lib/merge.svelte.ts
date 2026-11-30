import {
	type ConflictBlock,
	conflictText,
	parseConflicts,
	resolveRequest,
} from "@yaa/contracts/conflicts";
import type { GitRun, RepoState } from "@yaa/contracts/git";
import type { FileContent, GitChange } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { type editor, languages, Range } from "monaco-editor/editor";
import { untrack } from "svelte";
import { blockAt, type Take, takeLines } from "./merge-edit.ts";
import "./merge.css";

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
	// The file's text as the editor holds it, and the editor showing it.
	model: () => editor.ITextModel | undefined;
	view: () => editor.IStandaloneCodeEditor | undefined;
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
	model,
	view,
	save,
	fail,
}: MergeOptions) => {
	let file = $state.raw<Conflicted>();
	let blocks = $state.raw<ConflictBlock[]>([]);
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
	// Each editor's command behind the buttons over its conflicts.
	const commands = new WeakMap<editor.IStandaloneCodeEditor, string | null>();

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

	const lines = () => model()?.getLinesContent() ?? [];

	// Replaces a conflict with what was taken, as an edit that can be undone.
	const take = (index: number, which: Take) => {
		const text = model();
		const block = blocks[index];
		if (text === undefined || block === undefined) return;
		const taken = takeLines(lines(), block, which);
		const last = block.end === text.getLineCount();
		const end = last
			? { line: block.end, column: text.getLineMaxColumn(block.end) }
			: { line: block.end + 1, column: 1 };
		const eol = text.getEOL();
		view()?.pushUndoStop();
		text.pushEditOperations(
			[],
			[
				{
					range: new Range(block.start, 1, end.line, end.column),
					text: taken.join(eol) + (last || taken.length === 0 ? "" : eol),
				},
			],
			() => null,
		);
		view()?.pushUndoStop();
	};

	const reveal = (index: number) => {
		const block = blocks[index];
		if (block === undefined) return;
		at = index;
		view()?.setPosition({ lineNumber: block.start, column: 1 });
		view()?.revealLineInCenter(block.start);
		view()?.focus();
	};

	// The buttons over each conflict, and its colours, while the merge view
	// shows the model.
	$effect(() => {
		const target = view();
		const text = model();
		const shown = file;
		if (
			path() === undefined ||
			target === undefined ||
			text === undefined ||
			shown === undefined ||
			shown.path !== path()
		) {
			blocks = [];
			return;
		}
		const { current, incoming } = shown.sides;
		let command = commands.get(target);
		if (command === undefined) {
			command = target.addCommand(0, (_accessor, index: number, which: Take) =>
				take(index, which),
			);
			commands.set(target, command);
		}
		const marks = target.createDecorationsCollection();
		const whole = (from: number, to: number, className: string) =>
			from > to
				? []
				: [
						{
							range: new Range(from, 1, to, 1),
							options: { isWholeLine: true, className },
						},
					];
		const parse = () => {
			blocks = parseConflicts(text.getLinesContent());
			marks.set(
				blocks.flatMap(({ start, base, middle, end }) => [
					...whole(start, (base ?? middle) - 1, "yaa-conflict-current"),
					...(base === undefined
						? []
						: whole(base, middle - 1, "yaa-conflict-base")),
					...whole(middle + 1, end, "yaa-conflict-incoming"),
				]),
			);
		};
		untrack(parse);
		const changed = text.onDidChangeContent(parse);
		const moved = target.onDidChangeCursorPosition(({ position }) => {
			at = Math.max(blockAt(blocks, position.lineNumber), 0);
		});
		const lenses = languages.registerCodeLensProvider("*", {
			provideCodeLenses: (asked) => ({
				lenses:
					asked !== text || command === null
						? []
						: parseConflicts(asked.getLinesContent()).flatMap((block, index) =>
								(
									[
										["current", `Take ${current}`],
										["incoming", `Take ${incoming}`],
										["both", `Both, ${current} first`],
										["bothIncomingFirst", `Both, ${incoming} first`],
									] as const
								).map(([which, title]) => ({
									range: new Range(block.start, 1, block.start, 1),
									command: {
										id: command,
										title,
										arguments: [index, which],
									},
								})),
							),
				dispose() {},
			}),
		});
		return () => {
			lenses.dispose();
			changed.dispose();
			moved.dispose();
			marks.clear();
		};
	});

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
		lines,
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
