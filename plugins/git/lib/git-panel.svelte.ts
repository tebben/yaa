import type { Annotation } from "@yaa/contracts/annotations";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	GitAction,
	GitChange,
	GitSection,
} from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { isTextEntry } from "@yaa/ui/focus";
import { onDestroy, tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import { SvelteSet } from "svelte/reactivity";
import { createBranchActions, type Question } from "./branch-actions.svelte.ts";
import { createBranchChanges } from "./branch-changes.svelte.ts";
import { type ChangeRow, changeRows } from "./change-rows.ts";
import { coalesce } from "./coalesce.ts";
import { createConflictActions } from "./conflict-actions.svelte.ts";
import { footAction } from "./foot-action.ts";
import { createRepo } from "./repo.svelte.ts";
import { createRowFocus, type RowId } from "./row-focus.svelte.ts";
import { createStage } from "./stage.svelte.ts";
import { createStashes, stashFileKey } from "./stashes.svelte.ts";

const SECTIONS: readonly GitSection[] = ["staged", "unstaged"];

// The list's sections, top to bottom.
type Section = "conflicts" | GitSection | "branch" | "stashes";
const SHOWN_ORDER: readonly Section[] = [
	"conflicts",
	"staged",
	"unstaged",
	"branch",
	"stashes",
];

export const createGitPanel = (panel: PanelContext) => {
	// Undefined until core has answered once.
	let changes = $state.raw<GitChange[]>();
	// Why the last action failed, until the next one starts.
	let problem = $state<string>();
	const fail = (reason: string) => {
		problem = reason;
	};
	const failed = (error: unknown) => fail(errorMessage(error));
	// Why the panel may not show what is there, until the next read.
	let readProblem = $state<string>();
	const unread = (error: unknown) => {
		readProblem = errorMessage(error);
	};
	let message = $state("");
	let messageDirty = false;
	let messageTimer: ReturnType<typeof setTimeout> | undefined;
	const saveMessageNow = () => {
		clearTimeout(messageTimer);
		messageTimer = undefined;
		panel.storage
			.set("commitMessage", message === "" ? undefined : message)
			.catch(failed);
	};
	const setMessage = (next: string, immediate = false) => {
		message = next;
		messageDirty = true;
		if (immediate) saveMessageNow();
		else {
			clearTimeout(messageTimer);
			messageTimer = setTimeout(saveMessageNow, 200);
		}
	};
	let busy = $state(false);
	// A commit runs the hooks, which can take a while.
	let committing = $state(false);
	let generating = $state(false);
	let tree = $state(false);
	let treeDirty = false;
	void panel.storage.get("commitMessage").then((stored) => {
		if (!messageDirty && typeof stored === "string") message = stored;
	}, unread);
	void panel.storage.get("tree").then((stored) => {
		if (!treeDirty && typeof stored === "boolean") tree = stored;
	}, unread);
	onDestroy(() => {
		if (messageTimer !== undefined) saveMessageNow();
	});
	// The sections and folders that are folded, as `section` or `section/path`.
	const closed = new SvelteSet<string>();
	// What waits for an answer, and the row it was asked from.
	let question = $state.raw<Question & { from: number }>();
	const readChanges = coalesce(async () => {
		const unwatched = await watching.started().then(
			() => undefined,
			(error: unknown) => `Not updating on changes: ${errorMessage(error)}`,
		);
		changes = await panel.git.changes();
		readProblem = unwatched;
	}, unread);
	// Apart from the changes, which staging waits for and this takes longer
	// than.
	const readRepo = coalesce(async () => {
		const [state, list] = await Promise.all([
			panel.git.state(),
			panel.git.stashes(),
		]);
		repo.read(state);
		stashes.read(list);
	}, unread);
	const refresh = async () => {
		await Promise.all([readChanges(), readRepo(), branchChanges.read()]);
	};
	// The rows of every open section, in the order the list keys move.
	const order = (): RowId[] => [
		...listed("conflicts", conflicts.files),
		...listed("staged", sectionRows.staged),
		...listed("unstaged", sectionRows.unstaged),
		...listed("branch", branchChanges.files),
		...(shown("stashes") && stashes.open
			? stashes.shown.flatMap((stash) => [
					{ section: "stashes", path: stash.hash },
					...(stashes.filesOf(stash.hash) ?? []).map((file) => ({
						section: "stashes",
						path: stashFileKey(file),
					})),
				])
			: []),
	];
	const listed = (section: Section, rows: readonly { path: string }[]) =>
		shown(section) && isOpen(section)
			? rows.map(({ path }) => ({ section, path }))
			: [];
	const rowFocus = createRowFocus(order);
	const { focused, focusRow } = rowFocus;
	const ask = (asked: Question) => {
		question = { ...asked, from: focused() };
	};
	const cancelQuestion = () => {
		const at = question?.from ?? 0;
		question = undefined;
		void tick().then(() => focusRow(at));
	};
	// Whether a section is there at all: staged changes, conflicts, branch
	// changes and stashes only when there are some.
	const shown = (section: Section) => {
		switch (section) {
			case "conflicts":
				return conflicts.files.length > 0 && repo.state !== undefined;
			case "staged":
				return ofSection("staged").length > 0;
			case "unstaged":
				return true;
			case "branch":
				return branchChanges.base !== null && branchChanges.files.length > 0;
			case "stashes":
				return stashes.shown.length > 0;
		}
	};
	const isOpen = (section: Section) => {
		switch (section) {
			case "branch":
				return branchChanges.open;
			case "stashes":
				return stashes.open;
			default:
				return !closed.has(section);
		}
	};
	const shownSections = $derived(SHOWN_ORDER.filter(shown));
	// How many headings tall the list is. Headings stacked at its edges cover
	// the rows between them, so they stack only while a row fits besides.
	let listHeadings = $state(Number.POSITIVE_INFINITY);
	const stacked = $derived(listHeadings >= shownSections.length + 1);
	const attachList = (element: HTMLElement) => {
		const detach = rowFocus.attach(element);
		const resizing = new ResizeObserver(() => {
			listHeadings =
				element.clientHeight /
				Number.parseFloat(
					getComputedStyle(element).getPropertyValue("--spacing-control"),
				);
		});
		resizing.observe(element);
		return () => {
			resizing.disconnect();
			detach();
		};
	};

	const branchChanges = createBranchChanges(panel, unread);
	// The open annotations on each file, which its rows count.
	let annotations = $state.raw<readonly Annotation[]>([]);
	const watchedAnnotations = panel.annotations.watch((next) => {
		annotations = next;
	}, unread);
	onDestroy(() => watchedAnnotations.dispose());
	const openAnnotations = (path: string) =>
		annotations.filter(
			(one) =>
				(one.state === "open" || one.state === "sent") &&
				one.anchor.scope !== "change" &&
				one.anchor.path === path,
		).length;
	const repo = createRepo(panel, refresh);
	const stashes = createStashes(panel, () => repo.state?.branch, fail);
	const branch = createBranchActions({ panel, repo, ask, fail });
	let messageBox: HTMLElement | undefined;
	const progress = createStage({
		panel,
		state: () => repo.state,
		changes: () => changes?.length,
	});
	const conflicts = createConflictActions({
		panel,
		repo,
		changes: () => changes ?? [],
		ask,
		fail,
	});
	const watching = panel.files.watch(() => void refresh());
	void refresh();

	const run = async (task: () => Promise<void>) => {
		if (busy) return;
		busy = true;
		problem = undefined;
		try {
			await task();
			void readRepo();
			await readChanges();
		} catch (error) {
			problem = errorMessage(error);
		} finally {
			busy = false;
		}
	};
	const sectionRange = (section: string) => {
		const rows = rowFocus.rows();
		const start = rows.findIndex((row) => row.section === section);
		if (start < 0) return undefined;
		let end = start;
		while (end + 1 < rows.length && rows[end + 1]?.section === section) {
			end += 1;
		}
		return { start, end };
	};
	panel.list({
		enabled: () => !isTextEntry(document.activeElement),
		next: () => {
			const header = rowFocus.sectionHeader();
			if (header !== undefined) {
				const range = sectionRange(header);
				if (range === undefined) return false;
				void focusRow(range.start, "nearest");
				return true;
			}
			const at = focused();
			const rows = rowFocus.rows();
			if (at < 0 || rows[at + 1]?.section !== rows[at]?.section) return false;
			void focusRow(at + 1, "nearest");
			return true;
		},
		previous: () => {
			const header = rowFocus.sectionHeader();
			if (header !== undefined) {
				const secIndex = shownSections.findIndex(
					(section) => section === header,
				);
				if (secIndex > 0) {
					const previousSection = shownSections[secIndex - 1];
					const range =
						previousSection === undefined
							? undefined
							: sectionRange(previousSection);
					if (range !== undefined) {
						void focusRow(range.end, "nearest");
						return true;
					}
				}
				return false;
			}
			const at = focused();
			const rows = rowFocus.rows();
			if (at <= 0 || rows[at - 1]?.section !== rows[at]?.section) return false;
			void focusRow(at - 1, "nearest");
			return true;
		},
		first: () => {
			const at = focused();
			if (at <= 0 || rowFocus.count() === 0) return false;
			void focusRow(0, "nearest");
			return true;
		},
		last: () => {
			const count = rowFocus.count();
			const at = focused();
			if (at < 0 || count === 0 || at >= count - 1) return false;
			void focusRow(count - 1, "end");
			return true;
		},
		halfPage: (direction) => {
			const count = rowFocus.count();
			const at = focused();
			if (at < 0 || count === 0) return false;
			const rawHeight =
				document.activeElement instanceof HTMLElement
					? document.activeElement.getBoundingClientRect().height
					: 0;
			const rowHeight = rawHeight > 0 ? rawHeight : 28;
			const viewport = rowFocus.scroller?.clientHeight ?? 320;
			const step = Math.max(1, Math.floor(viewport / 2 / rowHeight));
			const next = Math.min(Math.max(at + direction * step, 0), count - 1);
			if (next === at) return false;
			void focusRow(next, "nearest");
			return true;
		},
	});

	const ofSection = (section: GitSection) =>
		(changes ?? []).filter(
			(change) => change[section] !== null && change[section] !== "unmerged",
		);
	const rowsOf = (section: GitSection) =>
		changeRows(
			changes ?? [],
			section,
			tree,
			(folder) => !closed.has(`${section}/${folder}`),
		);
	const sectionRows = $derived({
		staged: rowsOf("staged"),
		unstaged: rowsOf("unstaged"),
	});
	const toggle = (key: string) => {
		if (!closed.delete(key)) closed.add(key);
	};
	// The change row with focus, and the section it is in.
	const current = () => {
		const { section, path } = rowFocus.active();
		const of = SECTIONS.find((known) => known === section);
		if (of === undefined) return undefined;
		const row = sectionRows[of].find((row) => row.path === path);
		return row && { section: of, row };
	};
	// The conflicted file with focus.
	const currentConflict = () => {
		const { section, path } = rowFocus.active();
		return section === "conflicts" ? path : undefined;
	};

	// Focus stays where it was in the list as rows move between sections.
	const change = (action: GitAction, section: GitSection, paths: string[]) => {
		const at = focused();
		void run(async () => {
			await panel.git.change(action, section, paths);
		}).then(async () => {
			if (at < 0) return;
			await tick();
			focusRow(at);
		});
	};
	// With nothing staged, committing takes every change, as Stage all would;
	// not while files are in conflict, which need settling first.
	const unstagedFirst = () =>
		ofSection("staged").length === 0 && conflicts.files.length === 0
			? allPaths("unstaged")
			: [];
	const canCommit = () =>
		!busy &&
		message.trim() !== "" &&
		(ofSection("staged").length > 0 || unstagedFirst().length > 0);
	const commit = () => {
		if (!canCommit()) return;
		const staging = unstagedFirst();
		void run(async () => {
			committing = true;
			try {
				if (staging.length > 0) {
					await panel.git.change("stage", "unstaged", staging);
				}
				await panel.git.commit(message);
				setMessage("", true);
			} finally {
				committing = false;
			}
		});
	};
	// The typed message, if any, names the stash.
	const stash = async () => {
		if (await repo.run({ kind: "stash", message })) setMessage("", true);
	};
	const hasChanges = () => (changes?.length ?? 0) > 0;
	// Writes the message from the changes, following what is typed. The panel
	// stays usable meanwhile: a model takes seconds.
	const generate = async () => {
		if (generating || !hasChanges()) return;
		generating = true;
		problem = undefined;
		try {
			setMessage(await panel.git.generateMessage(message), true);
		} catch (error) {
			problem = errorMessage(error);
		} finally {
			generating = false;
		}
	};
	const allPaths = (section: GitSection) =>
		ofSection(section).map((change) => change.path);
	// Moves every change of a section to the other one.
	const moveAll = (action: "stage" | "unstage") => {
		const section = action === "stage" ? "unstaged" : "staged";
		const paths = allPaths(section);
		if (paths.length > 0) change(action, section, paths);
	};
	const stageAll = () => moveAll("stage");
	const askDiscard = (section: GitSection, paths: string[]) => {
		const what = paths.length === 1 ? paths[0] : `${paths.length} files`;
		ask({
			title: `Discard ${section} changes to ${what}?`,
			action: "Discard",
			run: () => change("discard", section, paths),
		});
	};
	const toggleTree = () => {
		tree = !tree;
		treeDirty = true;
		panel.storage.set("tree", tree).catch(failed);
	};

	// A question about the focused file, typed in the palette, for the
	// review's agent (docs/spec/14-review.md).
	const askAbout = () => {
		const { section, path } = rowFocus.active();
		if (path === undefined || section === "stashes") return;
		const at = current();
		if (at !== undefined && at.row.paths.join() !== path) return;
		panel.pick({
			label: `Ask about ${path}`,
			placeholder: `Ask about ${path}`,
			items: (query) =>
				query.trim() === ""
					? []
					: [{ id: query.trim(), label: query.trim(), detail: path }],
			empty: () => "Type the question; Enter sends it",
			accept: ({ id }) =>
				void run(async () => {
					await panel.annotations.ask({
						anchor: { scope: "file", path },
						text: id,
					});
				}),
		});
	};

	const open = (
		section: GitSection,
		path: string,
		focus: boolean,
		keep = false,
	) => {
		panel.openDocument({
			target: { kind: "diff", path, section },
			keep,
			focus,
		});
	};
	// What the focused change's own commands do with it.
	const onCurrent =
		(act: (row: ChangeRow, section: GitSection) => void) => () => {
			const at = current();
			if (at !== undefined) act(at.row, at.section);
		};
	const copy = (text: string) => {
		panel.copy(text).catch(failed);
	};

	const commands: Record<string, () => void> = {
		"git.ask": askAbout,
		"git.openDiff": onCurrent((row, section) => {
			if (!row.folder) open(section, row.path, true);
		}),
		"git.openFile": onCurrent((row) => {
			if (!row.folder) {
				panel.openDocument({
					target: { kind: "file", path: row.path },
					focus: true,
				});
			}
		}),
		"git.copyPath": onCurrent((row) =>
			copy(`${panel.worktree.path}/${row.path}`),
		),
		"git.copyRelativePath": onCurrent((row) => copy(row.path)),
		"git.stage": () => {
			const at = current();
			if (at === undefined) return;
			const action = at.section === "staged" ? "unstage" : "stage";
			change(action, at.section, at.row.paths);
		},
		"git.discard": () => {
			const at = current();
			if (at !== undefined) askDiscard(at.section, at.row.paths);
		},
		"git.stageAll": stageAll,
		"git.branchChanges": branchChanges.toggle,
		"git.commit": commit,
		"git.compose": () => messageBox?.querySelector("textarea")?.focus(),
		"git.generate": () => void generate(),
		"git.toggleView": toggleTree,
		"git.fetch": branch.fetch,
		"git.sync": branch.syncNow,
		"git.update": branch.updateFromBase,
		"git.merge": () => branch.pick("merge"),
		"git.rebase": () => branch.pick("rebase"),
		"git.stash": () => void stash(),
		"git.stashScope": stashes.toggleAll,
		"git.continue": conflicts.proceed,
		"git.abort": conflicts.abort,
		"git.markResolved": () => {
			const path = currentConflict();
			if (path !== undefined) conflicts.markResolved(path);
		},
		"git.resolveWithAgent": () => {
			const path = currentConflict();
			conflicts.resolveWithAgent(path === undefined ? undefined : [path]);
		},
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	// Registered only while there is a question or a task to cancel, so Escape
	// is free otherwise.
	const cancellable = $derived(question !== undefined || repo.task !== null);
	$effect(() => {
		if (!cancellable) return;
		const cancel = panel.commands.register("git.cancel", () => {
			if (question === undefined) repo.cancel();
			else cancelQuestion();
		});
		return () => cancel.dispose();
	});

	const action = $derived(
		footAction({
			stage: progress.stage,
			sync: branch.step,
			staged: ofSection("staged").length,
			changed: changes?.length ?? 0,
			state: repo.state,
			singular: progress.singular,
		}),
	);

	return {
		repo,
		branch,
		// Where the branch stands on its way to the default branch.
		progress,
		// The foot button's next step.
		get action() {
			return action;
		},
		// The commit message's box, which `git.compose` puts focus in.
		attachMessage: ((element: HTMLElement) => {
			messageBox = element;
			return () => {
				messageBox = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		branchChanges,
		openAnnotations,
		conflicts,
		stashes,
		get loaded() {
			return changes !== undefined;
		},
		attachList,
		attachVirtual: rowFocus.attachVirtual,
		// The element the sections scroll in.
		get scroller() {
			return rowFocus.scroller;
		},
		// Where the row last focused is in a section's rows, which keeps it
		// rendered; -1 when it is in another section.
		kept: rowFocus.keptIn,
		shown,
		// A heading's place in the stack of the shown sections' headings, and
		// whether they stack.
		stack(section: Section) {
			const top = Math.max(shownSections.indexOf(section), 0);
			return {
				top,
				bottom: Math.max(shownSections.length - 1 - top, 0),
				stacked,
			};
		},
		count: (section: GitSection) => ofSection(section).length,
		get hasChanges() {
			return hasChanges();
		},
		get canCommit() {
			return canCommit();
		},
		get committing() {
			return committing;
		},
		get generating() {
			return generating;
		},
		get canGenerate() {
			return !generating && hasChanges();
		},
		generate: () => void generate(),
		get problem() {
			return problem ?? readProblem ?? repo.problem;
		},
		// Staging goes on while a fetch or push does.
		get busy() {
			return busy;
		},
		get tree() {
			return tree;
		},
		rows: (section: GitSection) => sectionRows[section],
		isOpen,
		toggleSection: (section: GitSection | "conflicts") => toggle(section),
		toggleFolder: (section: GitSection, path: string) =>
			toggle(`${section}/${path}`),
		toggleTree,
		open,
		// A change's context menu, which takes focus as it opens.
		menuOf: (section: GitSection, row: ChangeRow) =>
			panel.contextMenu("git.change", {
				keys: () => ({
					"git.folder": row.folder,
					"git.staged": section === "staged",
					"git.deleted": !row.folder && row.status === "deleted",
				}),
			}),
		openDocument: panel.openDocument,
		keysFor: panel.commands.keysFor,
		get message() {
			return message;
		},
		set message(value: string) {
			setMessage(value);
		},
		get question() {
			return question;
		},
		answer() {
			const asked = question;
			question = undefined;
			asked?.run();
		},
		cancelQuestion,
		ask,
		stage(paths: string[]) {
			change("stage", "unstaged", paths);
		},
		unstage(paths: string[]) {
			change("unstage", "staged", paths);
		},
		askDiscard,
		askDiscardAll: (section: GitSection) =>
			askDiscard(section, allPaths(section)),
		stageAll,
		unstageAll: () => moveAll("unstage"),
		commit,
		stash: () => void stash(),
	};
};

export type GitPanelController = ReturnType<typeof createGitPanel>;
