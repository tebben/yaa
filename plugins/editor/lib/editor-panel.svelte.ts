import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { errorMessage } from "@yaa/contracts/errors";
import type { Disposable } from "@yaa/contracts/protocol";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { onDestroy, tick, untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import * as z from "zod";
import { createAnnotations } from "./annotations.svelte.ts";
import { createDiffModels, isDiff } from "./diff-models.svelte.ts";
import { createDiffView } from "./diff-view.svelte.ts";
import { createDocuments } from "./documents.svelte.ts";
import { type EditorSettings, editorSettings } from "./editor-options.ts";
import { createEditorView } from "./editor-view.svelte.ts";
import { imageMime } from "./markdown-preview.svelte.ts";
import { createMerge } from "./merge.svelte.ts";
import { draft, readStored, storedTabs, type TabsState } from "./stored.ts";
import {
	activateTab,
	closeTab,
	cycleTab,
	keepTab,
	NO_TABS,
	openTab,
	reopenTab,
	tabDetail,
	tabLabels,
	targetKey,
	usesFile,
	writable,
} from "./tabs.ts";

// How many files quick open lists.
const PICK_LIMIT = 50;

// The editor panel: its tabs, which survive restarts, the file on screen and
// the panel's commands. Call while the component sets up.
export const createEditorPanel = (panel: PanelContext) => {
	let tabs = $state.raw<TabsState>(NO_TABS);
	const reading = new SvelteSet<string>();
	const outlines = new SvelteSet<string>();
	// The tab waiting for an answer on its unsaved text before it closes.
	let closing = $state<string>();
	let cancel: Disposable | undefined;
	// The last thing that failed, and why the worktree is not watched.
	let failure = $state<string>();
	let unwatched = $state<string>();
	let wrapTabs = $state(false);
	const fail = (reason: unknown) => {
		failure = errorMessage(reason);
	};

	const view = createEditorView(() => saveActive(), panel.captureKeys);
	const diffView = createDiffView(() => saveActive(), panel.captureKeys);
	const diffs = createDiffModels(panel, fail);
	// The latest settings, which come before the panel renders.
	let latest: EditorSettings | undefined;
	panel.settings.watch((values) => {
		latest = editorSettings.parse(values);
		wrapTabs = latest["editor.wrapTabs"];
		view.configure(latest);
		diffView.configure(latest);
	});
	const documents = createDocuments({
		panel,
		// An edited file stays open.
		edited: (path) => {
			for (const tab of tabs.open) {
				if (tab.target.path === path && tab.preview) {
					update(keepTab(tabs, targetKey(tab.target)));
				}
			}
		},
		fail,
	});
	const selectedTarget = $derived(
		tabs.open.find((tab) => targetKey(tab.target) === tabs.active)?.target,
	);
	const active = $derived(
		selectedTarget === undefined || !usesFile(selectedTarget)
			? undefined
			: documents.get(selectedTarget.path),
	);
	const merge = createMerge({
		panel,
		path: () =>
			selectedTarget?.kind === "merge" ? selectedTarget.path : undefined,
		model: () => active?.model,
		view: () => view.editor,
		save: (path) => save(path),
		fail,
	});
	const diffModified = $derived(
		selectedTarget !== undefined &&
			active?.disk === "deleted" &&
			!documents.isDirty(selectedTarget.path)
			? undefined
			: active?.model,
	);
	const markdown = $derived(
		selectedTarget?.kind === "file" &&
			/\.md$/i.test(selectedTarget.path) &&
			active?.model !== undefined,
	);
	const readMode = $derived(
		selectedTarget?.kind === "file" && reading.has(selectedTarget.path),
	);
	let preview: HTMLElement | undefined;
	const toggleMarkdown = () => {
		const path = selectedTarget?.path;
		if (!markdown || path === undefined) return;
		if (reading.has(path)) {
			reading.delete(path);
			void tick().then(() => view.focus());
		} else {
			reading.add(path);
			void tick().then(() => preview?.focus());
		}
	};
	const toggleToc = () => {
		const path = selectedTarget?.path;
		if (path === undefined || !markdown || !readMode) return;
		if (outlines.has(path)) outlines.delete(path);
		else outlines.add(path);
	};
	$effect(() => {
		if (!markdown) return;
		const mode = panel.commands.register(
			"editor.toggleMarkdown",
			toggleMarkdown,
		);
		const toc = readMode
			? panel.commands.register("editor.toggleMarkdownToc", toggleToc)
			: undefined;
		return () => {
			mode.dispose();
			toc?.dispose();
		};
	});

	// Takes the tabs, lets go of the files no tab shows, loads the active one
	// and stores the result.
	const show = (next: TabsState) => {
		for (const { target } of tabs.open) {
			const { path } = target;
			if (
				!next.open.some(
					(tab) => usesFile(tab.target) && tab.target.path === path,
				)
			) {
				documents.discard(path);
				reading.delete(path);
				outlines.delete(path);
			}
		}
		tabs = next;
		const target = next.open.find(
			(tab) => targetKey(tab.target) === next.active,
		)?.target;
		if (target !== undefined && writable(target)) {
			documents
				.open(target.path)
				.then(() => {
					if (target.kind === "diff" && target.section === "unstaged") {
						documents.createMissing(target.path);
					}
				})
				.catch(fail);
		}
	};
	// Nothing opens or closes until what was open is back, so it is not
	// overwritten.
	let back = false;
	const update = (next: TabsState) => {
		if (!back) return;
		const switched = next.active !== tabs.active;
		if (switched) show(next);
		else tabs = next;
		panel.storage.set("tabs", next).catch(fail);
	};

	const restored = Promise.all([
		readStored(panel.storage, "tabs", storedTabs, NO_TABS),
		readStored(panel.storage, "drafts", z.array(draft), []),
	]).then(([kept, drafts]) => {
		documents.restore(drafts);
		show(kept);
		back = true;
	});
	restored.catch(fail);
	const whenRestored = (task: () => void) => {
		restored.then(task).catch(fail);
	};

	// The disk changed, or may have.
	const follow = () => {
		void watch();
		documents.sync().catch(fail);
		merge.reload();
		void diffs.load(
			isDiff(selectedTarget) ? selectedTarget : undefined,
			diffModified,
			active?.unreadable,
		);
	};
	const watching = panel.files.watch(follow);
	const watch = () =>
		watching.started().then(
			() => {
				unwatched = undefined;
			},
			(error: unknown) => {
				unwatched = `Not updating on changes: ${errorMessage(error)}`;
			},
		);
	void watch();

	$effect(() => {
		// The merge view settles conflicts in the file's own text.
		const text =
			selectedTarget?.kind === "file" || selectedTarget?.kind === "merge"
				? selectedTarget
				: undefined;
		view.display(text?.path, text && active?.model);
	});
	$effect(() => {
		const target = selectedTarget;
		const model = diffModified;
		const unreadable = active?.unreadable;
		untrack(
			() =>
				void diffs.load(isDiff(target) ? target : undefined, model, unreadable),
		);
	});
	$effect(() => diffView.display(diffs.models));
	onDestroy(documents.dispose);
	onDestroy(diffs.dispose);

	const annotations = createAnnotations({
		panel,
		fail,
		targets: [
			// The new side first, which the annotate command takes when neither
			// side of a diff has focus.
			{
				editor: () => view.editor,
				text: () => {
					const model = active?.model;
					return selectedTarget?.kind === "file" && !readMode && model
						? {
								model,
								path: selectedTarget.path,
								source: "worktree",
								exact: true,
							}
						: undefined;
				},
			},
			{
				editor: () => diffView.modified,
				text: () => {
					const shown = diffs.models;
					// Not on a commit's diff, whose texts annotations do not name.
					return selectedTarget?.kind === "diff" && shown
						? {
								model: shown.modified,
								path: selectedTarget.path,
								source: "worktree",
								exact: selectedTarget.section === "unstaged",
							}
						: undefined;
				},
			},
			{
				editor: () => diffView.original,
				text: () => {
					const shown = diffs.models;
					return selectedTarget?.kind === "diff" && shown
						? {
								model: shown.original,
								path: shown.originalPath,
								source: selectedTarget.section === "staged" ? "head" : "index",
								exact: true,
							}
						: undefined;
				},
			},
		],
	});

	const stopClosing = () => {
		closing = undefined;
		cancel?.dispose();
		cancel = undefined;
	};

	const goTo = (path: string, to?: Parameters<typeof view.goTo>[1]) => {
		if (reading.has(path) && to?.at === undefined) {
			if (to?.focus !== false) void tick().then(() => preview?.focus());
		} else view.goTo(path, to);
	};

	const close = (id: string) => {
		stopClosing();
		update(closeTab(tabs, id));
		const next = tabs.open.find(
			(tab) => targetKey(tab.target) === tabs.active,
		)?.target;
		if (next?.kind === "file") goTo(next.path);
	};

	// A tab with unsaved text asks first.
	const requestClose = (id: string) => {
		const target = tabs.open.find(
			(tab) => targetKey(tab.target) === id,
		)?.target;
		if (target === undefined) return;
		const { path } = target;
		if (
			!usesFile(target) ||
			!documents.isDirty(path) ||
			tabs.open.some(
				(tab) =>
					usesFile(tab.target) &&
					tab.target.path === path &&
					targetKey(tab.target) !== id,
			)
		) {
			close(id);
			return;
		}
		update(activateTab(tabs, id));
		closing = id;
		// Registered only while there is something to cancel, so Escape is the
		// editor's otherwise.
		cancel ??= panel.commands.register("editor.cancel", () => {
			stopClosing();
			view.focus();
		});
	};

	const select = (next: TabsState, to?: Parameters<typeof view.goTo>[1]) => {
		stopClosing();
		const target = next.open.find(
			(tab) => targetKey(tab.target) === next.active,
		)?.target;
		// Going to a place in a file leaves its read view.
		const leftReading =
			target !== undefined &&
			to?.at !== undefined &&
			reading.delete(target.path);
		update(next);
		// The text editor is hidden while the file is read, and takes focus only
		// once it shows.
		if (target?.kind === "file" && leftReading) {
			void tick().then(() => goTo(target.path, to));
		} else if (target?.kind === "file") goTo(target.path, to);
		else if (target?.kind === "merge") view.goTo(target.path, to);
		else if (isDiff(target)) diffView.goTo(targetKey(target), to);
	};

	const save = async (path: string, overwrite = false): Promise<boolean> => {
		failure = undefined;
		try {
			// A restored file that was never shown has no text to write yet.
			await documents.open(path);
			return await documents.save(path, overwrite);
		} catch (error) {
			fail(error);
			return false;
		}
	};

	const quickOpen = async () => {
		const { files } = await panel.git.files();
		panel.pick({
			label: "Go to file",
			placeholder: "Type a file name",
			items: (query) =>
				fuzzyMatch(query, files, (path) => path)
					.slice(0, PICK_LIMIT)
					.map((path) => ({ id: path, label: path, mono: true })),
			empty: () => "No matching files",
			accept: ({ id }) =>
				select(openTab(tabs, { kind: "file", path: id }, false)),
		});
	};

	const saveActive = () => {
		if (selectedTarget !== undefined && writable(selectedTarget)) {
			void save(selectedTarget.path);
		}
	};
	// Registered only while the merge view shows.
	const merging = $derived(selectedTarget?.kind === "merge");
	$effect(() => {
		if (!merging) return;
		const handlers: Record<string, () => void> = {
			"editor.merge.next": merge.next,
			"editor.merge.previous": merge.previous,
			"editor.merge.current": () => merge.take("current"),
			"editor.merge.incoming": () => merge.take("incoming"),
			"editor.merge.both": () => merge.take("both"),
			"editor.merge.resolve": () => {
				void merge.resolve();
			},
		};
		const registered = Object.entries(handlers).map(([command, run]) =>
			panel.commands.register(command, run),
		);
		return () => {
			for (const command of registered) command.dispose();
		};
	});
	const commands: Record<string, () => void> = {
		"editor.quickOpen": () => whenRestored(() => quickOpen().catch(fail)),
		"editor.save": saveActive,
		"editor.reopenTab": () => select(reopenTab(tabs)),
		"editor.keepTab": () => {
			if (tabs.active !== null) update(keepTab(tabs, tabs.active));
		},
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	// Registered only while there is another tab to go to, so without one
	// Shift H and L go to the panel's neighbours in its group.
	const hasTabs = $derived(tabs.open.length > 1);
	$effect(() => {
		if (!hasTabs) return;
		const next = panel.commands.register("editor.nextTab", () =>
			select(cycleTab(tabs, 1)),
		);
		const previous = panel.commands.register("editor.previousTab", () =>
			select(cycleTab(tabs, -1)),
		);
		return () => {
			next.dispose();
			previous.dispose();
		};
	});
	// Registered only while there is a tab, so without one its key closes the
	// panel.
	const hasTab = $derived(tabs.active !== null);
	$effect(() => {
		if (!hasTab) return;
		const closeTab = panel.commands.register("editor.closeTab", () => {
			if (tabs.active !== null) requestClose(tabs.active);
		});
		return () => closeTab.dispose();
	});
	panel.handleClose(() => {
		const { active: path } = tabs;
		if (path === null) return false;
		if (closing !== path) requestClose(path);
		return true;
	});
	panel.handleOpenDocument(({ target, at, keep, focus }) =>
		whenRestored(() =>
			select(
				openTab(
					tabs,
					target,
					keep === true ||
						(isDiff(target) && tabs.active === targetKey(target)),
				),
				{ at, focus },
			),
		),
	);

	return {
		view,
		diffView,
		merge,
		worktree: panel.worktree.id,
		// For editors the panel's views make themselves.
		settings(): EditorSettings {
			if (latest === undefined) {
				throw new Error("The editor renders before its settings");
			}
			return latest;
		},
		openFile: (path: string) =>
			select(openTab(tabs, { kind: "file", path }, true)),
		annotations,
		get wrapTabs() {
			return wrapTabs;
		},
		get diffProblem() {
			return diffs.problem;
		},
		get markdown() {
			return markdown;
		},
		get readMode() {
			return readMode;
		},
		get toc() {
			return selectedTarget !== undefined && outlines.has(selectedTarget.path);
		},
		toggleMarkdown,
		toggleToc,
		setPreview(element: HTMLElement | undefined) {
			preview = element;
		},
		async readImage(path: string) {
			const mime = imageMime(path);
			if (mime === undefined) throw new Error("Unsupported image type");
			const result = await panel.files.readBytes(path);
			if (result.kind !== "bytes") throw new Error(result.kind);
			return { data: result.data, mime };
		},
		fetchImage: (url: string) => panel.files.fetchImage(url),
		openMarkdownFile: (path: string) =>
			select(openTab(tabs, { kind: "file", path }, false)),
		get tabs() {
			const labels = tabLabels(tabs.open.map((tab) => tab.target.path));
			return tabs.open.map((tab, index) => ({
				id: targetKey(tab.target),
				name: labels[index]?.name ?? tab.target.path,
				detail: tabDetail(tab.target) ?? labels[index]?.folder,
				title: tab.target.path,
				active: targetKey(tab.target) === tabs.active,
				italic: tab.preview,
				struck:
					usesFile(tab.target) &&
					documents.get(tab.target.path)?.disk === "deleted",
				dot:
					usesFile(tab.target) && documents.isDirty(tab.target.path)
						? "unsaved"
						: undefined,
			}));
		},
		// The file on screen, if a tab is open.
		get active() {
			return selectedTarget === undefined
				? undefined
				: {
						path: selectedTarget.path,
						target: selectedTarget,
						document: active,
					};
		},
		get closing() {
			return closing;
		},
		get closingPath() {
			return tabs.open.find((tab) => targetKey(tab.target) === closing)?.target
				.path;
		},
		get problem() {
			return failure ?? unwatched;
		},
		select: (path: string) => select(activateTab(tabs, path)),
		keep: (path: string) => update(keepTab(tabs, path)),
		close: requestClose,
		closeActive() {
			if (tabs.active !== null) requestClose(tabs.active);
		},
		save: (path: string) => void save(path),
		overwrite: (path: string) => void save(path, true),
		revert(path: string) {
			documents.revert(path).catch(fail);
		},
		// The answers to the question before closing.
		async saveAndClose(id: string) {
			const target = tabs.open.find(
				(tab) => targetKey(tab.target) === id,
			)?.target;
			if (target !== undefined && (await save(target.path))) close(id);
			else stopClosing();
		},
		discardAndClose: close,
		keepOpen() {
			stopClosing();
			view.focus();
		},
	};
};

export type EditorPanelController = ReturnType<typeof createEditorPanel>;
