import { errorMessage } from "@yaa/contracts/errors";
import type { Disposable } from "@yaa/contracts/protocol";
import { imageMime } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import { onDestroy, tick, untrack } from "svelte";
import * as z from "zod";
import {
	type AnnotationTarget,
	createAnnotations,
} from "./annotations.svelte.ts";
import { createArtifactView } from "./artifact-view.svelte.ts";
import { createDiffTexts, editsFile, isDiff } from "./diff-texts.svelte.ts";
import { createDiffView } from "./diff-view.svelte.ts";
import { createDocuments } from "./documents.svelte.ts";
import { createEditorMenu } from "./editor-menu.svelte.ts";
import { type EditorSettings, editorSettings } from "./editor-options.ts";
import { createFileView, type GoTo } from "./file-view.svelte.ts";
import { createImageZoom } from "./image-zoom.svelte.ts";
import { createMerge } from "./merge.svelte.ts";
import { createReadView } from "./read-view.svelte.ts";
import { createReviewReport } from "./review-report.svelte.ts";
import { createSplitView } from "./split-view.svelte.ts";
import { draft, readStored, type TabsState, tabsState } from "./stored.ts";
import {
	activateTab,
	closeOtherTabs,
	closeTab,
	cycleTab,
	isVirtual,
	keepAllTabs,
	keepTab,
	NO_TABS,
	openTab,
	reopenTab,
	tabDetail,
	tabLabels,
	targetKey,
	targetPath,
	usesFile,
	virtualName,
	writable,
} from "./tabs.ts";

// The editor panel: its tabs, which survive restarts, the file on screen and
// the panel's commands. Call while the component sets up.
export const createEditorPanel = (panel: PanelContext) => {
	let tabs = $state.raw<TabsState>(NO_TABS);
	// The tab waiting for an answer on its unsaved text before it closes.
	let closing = $state<string>();
	let cancel: Disposable | undefined;
	// The last thing that failed, and why the worktree is not watched.
	let failure = $state<string>();
	let unwatched = $state<string>();
	let wrapTabs = $state(false);
	let previewTabs = false;
	const fail = (reason: unknown) => {
		failure = errorMessage(reason);
	};

	const vimHost = {
		save: () => saveActive(),
		run: (command: string) => panel.commands.run(command),
	};
	// The editors take what the annotations and the merge view add to them,
	// which are made below.
	const view = createFileView(vimHost, panel, () => [
		annotations.extensionOf(fileText),
		merge.extension,
	]);
	const diffView = createDiffView(vimHost, panel, {
		modified: () => annotations.extensionOf(newSide),
		original: () => annotations.extensionOf(oldSide),
	});
	const focusText = () => view.focus();
	const diffs = createDiffTexts(panel, fail);
	// What it takes from the panel is made below, and asked for later.
	const split = createSplitView({
		panel,
		text: (path) => documents.get(path)?.text,
		load: (path) => {
			documents.open(path).catch(fail);
		},
		save: (path) => void save(path),
		extra: () => annotations.extensionOf(splitText),
		changed: (path) => {
			panel.storage.set("split", path ?? null).catch(fail);
		},
	});
	// The latest settings, which come before the panel renders.
	let latest: EditorSettings | undefined;
	panel.settings.watch((values) => {
		latest = editorSettings.parse(values);
		wrapTabs = latest["editor.wrapTabs"];
		previewTabs = latest["editor.previewTabs"];
		view.configure(latest);
		diffView.configure(latest);
		split.view.configure(latest);
	});
	const documents = createDocuments({
		panel,
		// An edited file stays open.
		edited: (path) => {
			for (const tab of tabs.open) {
				if (targetPath(tab.target) === path && tab.preview) {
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
	const report = createReviewReport(
		panel,
		() => selectedTarget?.kind === "report",
		fail,
	);
	const artifact = createArtifactView(() =>
		selectedTarget?.kind === "artifact" ? selectedTarget : undefined,
	);
	const merge = createMerge({
		panel,
		path: () =>
			selectedTarget?.kind === "merge" ? selectedTarget.path : undefined,
		text: () => active?.text,
		view: () => view.view,
		shown: () => view.shown,
		save: (path) => save(path),
		fail,
	});
	const diffModified = $derived(
		selectedTarget !== undefined &&
			usesFile(selectedTarget) &&
			active?.disk === "deleted" &&
			!documents.isDirty(selectedTarget.path)
			? undefined
			: active?.text,
	);
	const read = createReadView({
		panel,
		path: () =>
			selectedTarget?.kind === "file" ? selectedTarget.path : undefined,
		report: () => selectedTarget?.kind === "report",
		text: () => active?.text,
		focusEditor: focusText,
		fail,
	});

	const zoom = createImageZoom({
		panel,
		shown: () => {
			if (artifact.kind === "image") return artifact.url;
			const image = read.image;
			return image && "url" in image && selectedTarget?.kind === "file"
				? selectedTarget.path
				: undefined;
		},
	});

	// Takes the tabs, lets go of the files no tab shows and loads the active
	// one if it changed.
	const show = (next: TabsState) => {
		for (const { target } of tabs.open) {
			if (!usesFile(target)) continue;
			const { path } = target;
			if (
				!next.open.some(
					(tab) => usesFile(tab.target) && tab.target.path === path,
				)
			) {
				// The split shows a file of the tabs, so it goes with the last one.
				if (split.path === path) split.close();
				documents.discard(path);
				view.forget(path);
				read.forget(path);
			}
		}
		const switched = next.active !== tabs.active;
		tabs = next;
		if (!switched) return;
		const target = next.open.find(
			(tab) => targetKey(tab.target) === next.active,
		)?.target;
		if (target !== undefined && writable(target)) {
			documents.open(target.path).catch(fail);
		}
	};
	// Nothing opens or closes until what was open is back, so it is not
	// overwritten.
	let back = false;
	const update = (next: TabsState) => {
		if (!back) return;
		show(next);
		panel.storage.set("tabs", next).catch(fail);
	};

	// Turning previews off keeps the one that is open. After the first watch,
	// which has set `previewTabs`.
	panel.settings.watch(() => {
		const kept = keepAllTabs(tabs);
		if (!previewTabs && back && kept !== tabs) update(kept);
	});

	const restored = Promise.all([
		readStored(panel.storage, "tabs", tabsState, NO_TABS),
		readStored(panel.storage, "drafts", z.array(draft), []),
		readStored(panel.storage, "split", z.string().nullable(), null),
	]).then(([kept, drafts, beside]) => {
		documents.restore(drafts);
		show(previewTabs ? kept : keepAllTabs(kept));
		back = true;
		if (
			beside !== null &&
			kept.open.some((tab) => targetPath(tab.target) === beside)
		) {
			split.restore(beside);
		}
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
		view.display(text?.path, text && active?.text);
	});
	// A diff that edits a file not on disk, because it never was or went while
	// open, edits an empty one, so saving makes the file again.
	$effect(() => {
		const target = selectedTarget;
		if (isDiff(target) && editsFile(target) && active !== undefined) {
			untrack(() => documents.createMissing(target.path));
		}
	});
	$effect(() => {
		const target = selectedTarget;
		const modified = diffModified;
		const unreadable = active?.unreadable;
		untrack(
			() =>
				void diffs.load(
					isDiff(target) ? target : undefined,
					modified,
					unreadable,
				),
		);
	});
	$effect(() => diffView.display(diffs.texts));
	$effect(() =>
		panel.showsFile(
			selectedTarget === undefined ? undefined : targetPath(selectedTarget),
		),
	);
	onDestroy(documents.dispose);
	onDestroy(diffs.dispose);

	// The texts of the panel that take annotations, each with its editor.
	const fileText: AnnotationTarget = {
		view: () => view.view,
		text: () => {
			const doc = view.shown;
			return selectedTarget?.kind === "file" &&
				!read.current &&
				doc !== undefined &&
				doc === active?.text
				? {
						doc,
						path: selectedTarget.path,
						source: "worktree",
						exact: true,
					}
				: undefined;
		},
	};
	const splitText: AnnotationTarget = {
		view: () => split.view.view,
		text: () => {
			const doc = split.view.shown;
			return doc !== undefined && split.path !== undefined
				? { doc, path: split.path, source: "worktree", exact: true }
				: undefined;
		},
	};
	const newSide: AnnotationTarget = {
		view: () => diffView.modified,
		text: () => {
			const shown = diffs.texts;
			// Not on a commit's diff, whose texts annotations do not name.
			return (selectedTarget?.kind === "diff" ||
				selectedTarget?.kind === "branch") &&
				shown
				? {
						doc: shown.modified,
						path: selectedTarget.path,
						source: "worktree",
						exact: editsFile(selectedTarget),
					}
				: undefined;
		},
	};
	const oldSide: AnnotationTarget = {
		view: () => diffView.original,
		text: () => {
			const shown = diffs.texts;
			if (shown === undefined) return undefined;
			switch (selectedTarget?.kind) {
				case "diff":
					return {
						doc: shown.original,
						path: shown.originalPath,
						source: selectedTarget.section === "staged" ? "head" : "index",
						exact: true,
					};
				case "branch":
					return {
						doc: shown.original,
						path: shown.originalPath,
						source: { commit: selectedTarget.base },
						exact: true,
					};
				default:
					return undefined;
			}
		},
	};
	const annotations = createAnnotations({
		panel,
		fail,
		// The new side before the old one, which the annotate command takes
		// when neither side of a diff has focus.
		targets: [fileText, newSide, oldSide, splitText],
	});

	const stopClosing = () => {
		closing = undefined;
		cancel?.dispose();
		cancel = undefined;
	};

	const goTo = (path: string, to?: GoTo) => {
		if (read.shows(path)) {
			if (to?.focus !== false) read.focus(path);
		} else view.goTo(path, to);
	};

	const close = (id: string) => {
		stopClosing();
		update(closeTab(tabs, id));
		const next = tabs.open.find(
			(tab) => targetKey(tab.target) === tabs.active,
		)?.target;
		if (next?.kind === "file") goTo(next.path);
		else if (next?.kind === "report") read.focusReport();
	};

	// A tab with unsaved text asks first.
	const requestClose = (id: string) => {
		const target = tabs.open.find(
			(tab) => targetKey(tab.target) === id,
		)?.target;
		if (target === undefined) return;
		if (
			!usesFile(target) ||
			!documents.isDirty(target.path) ||
			tabs.open.some(
				(tab) =>
					usesFile(tab.target) &&
					tab.target.path === target.path &&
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
			focusText();
		});
	};

	const select = (next: TabsState, to?: GoTo) => {
		stopClosing();
		const target = next.open.find(
			(tab) => targetKey(tab.target) === next.active,
		)?.target;
		// Going to a place in a file leaves its read view.
		const leftReading =
			target?.kind === "file" &&
			to?.at !== undefined &&
			read.showText(target.path);
		update(next);
		// The text editor is hidden while the file is read, and takes focus only
		// once it shows.
		if (target?.kind === "file" && leftReading) {
			void tick().then(() => goTo(target.path, to));
		} else if (target?.kind === "file") goTo(target.path, to);
		else if (target?.kind === "merge") view.goTo(target.path, to);
		else if (target?.kind === "report") {
			if (to?.focus !== false) read.focusReport();
		} else if (isDiff(target)) diffView.goTo(targetKey(target), to);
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

	// The side that is typed in saves its own file.
	const saveActive = () => {
		if (split.focused && split.path !== undefined) {
			void save(split.path);
		} else if (selectedTarget !== undefined && writable(selectedTarget)) {
			void save(selectedTarget.path);
		}
	};
	// Registered only while the merge view shows.
	const merging = $derived(selectedTarget?.kind === "merge");
	registerCommands(
		panel.commands,
		{
			"editor.merge.next": merge.next,
			"editor.merge.previous": merge.previous,
			"editor.merge.current": () => merge.take("current"),
			"editor.merge.incoming": () => merge.take("incoming"),
			"editor.merge.both": () => merge.take("both"),
			"editor.merge.resolve": () => {
				void merge.resolve();
			},
		},
		() => merging,
	);
	const menu = createEditorMenu({
		panel,
		markdown: () =>
			selectedTarget?.kind === "report"
				? report.text
				: active?.text?.text.toString(),
		fail,
	});
	// The tab a context menu is open on, which the tab commands act on in place
	// of the active one until it closes.
	let menuTab: string | undefined;
	const tabOf = () => menuTab ?? tabs.active ?? undefined;
	const pathOf = (id: string | undefined) => {
		const target = tabs.open.find(
			(tab) => targetKey(tab.target) === id,
		)?.target;
		return target === undefined ? undefined : targetPath(target);
	};
	const tabMenu = (id: string) =>
		panel.contextMenu("editor.tab", {
			open: () => {
				menuTab = id;
			},
			close: () => {
				menuTab = undefined;
			},
			keys: () => ({
				"editor.tabFile": pathOf(id) !== undefined,
				"editor.tabKept": !tabs.open.some(
					(tab) => targetKey(tab.target) === id && tab.preview,
				),
			}),
		});
	// Runs `act` with the tab's file, if it shows one.
	const withPath = (act: (path: string) => void) => () => {
		const path = pathOf(tabOf());
		if (path !== undefined) act(path);
	};
	const copy = (text: string) => {
		panel.copy(text).catch(fail);
	};
	registerCommands(panel.commands, {
		...menu.commands,
		"editor.closeOthers": () => {
			const id = tabOf();
			if (id === undefined) return;
			select(
				closeOtherTabs(
					tabs,
					id,
					(target) => !usesFile(target) || !documents.isDirty(target.path),
				),
			);
		},
		"editor.copyPath": withPath((path) =>
			copy(`${panel.worktree.path}/${path}`),
		),
		"editor.copyRelativePath": withPath(copy),
		"editor.reveal": withPath((path) => {
			panel.files.reveal(path).catch(fail);
		}),
		"editor.save": saveActive,
		"editor.splitRight": withPath(split.open),
		"editor.reopenTab": () => select(reopenTab(tabs)),
		"editor.keepTab": () => {
			const id = tabOf();
			if (id !== undefined) update(keepTab(tabs, id));
		},
	});
	// Registered only while there is another tab to go to, so without one
	// Shift H and L go to the panel's neighbours in its group.
	registerCommands(
		panel.commands,
		{
			"editor.nextTab": () => select(cycleTab(tabs, 1)),
			"editor.previousTab": () => select(cycleTab(tabs, -1)),
		},
		() => tabs.open.length > 1,
	);
	registerCommands(
		panel.commands,
		{
			"editor.closeSplit": () => {
				split.close();
				focusText();
			},
			"editor.focusOtherSide": () => {
				if (split.focused) focusText();
				else split.view.focus();
			},
		},
		() => split.path !== undefined,
	);
	// Registered only while there is a tab, so without one its key closes the
	// panel.
	registerCommands(
		panel.commands,
		{
			"editor.closeTab": () => {
				const id = tabOf();
				if (id !== undefined) requestClose(id);
			},
		},
		() => tabs.active !== null,
	);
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
						!previewTabs ||
						(isDiff(target) && tabs.active === targetKey(target)),
				),
				{ at, focus },
			),
		),
	);

	// Focus coming into the panel has the views that follow the file show it
	// again.
	const announce = (element: HTMLElement) => {
		const entered = ({ relatedTarget }: FocusEvent) => {
			if (!(relatedTarget instanceof Node && element.contains(relatedTarget))) {
				panel.showsFile(
					selectedTarget === undefined ? undefined : targetPath(selectedTarget),
				);
			}
		};
		element.addEventListener("focusin", entered);
		return () => element.removeEventListener("focusin", entered);
	};

	return {
		announce,
		menu: { code: menu.code, markdown: menu.markdown },
		view,
		diffView,
		merge,
		// For editors the panel's views make themselves to tell flash jump the
		// text they show.
		jumpText: panel.jumpText,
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
		split: {
			view: split.view,
			get path() {
				return split.path;
			},
			get hasText() {
				return split.view.shown !== undefined;
			},
			get unsaved() {
				return split.path !== undefined && documents.isDirty(split.path);
			},
			// Whether the file the tabs show can go beside them.
			get offered() {
				return (
					selectedTarget !== undefined &&
					targetPath(selectedTarget) !== undefined
				);
			},
			// Puts the tabs' file beside them, or closes what is there.
			toggle() {
				const path =
					selectedTarget === undefined ? undefined : targetPath(selectedTarget);
				if (split.path !== undefined) split.close();
				else if (path !== undefined) split.open(path);
			},
			close: split.close,
		},
		get wrapTabs() {
			return wrapTabs;
		},
		get diffProblem() {
			return diffs.problem;
		},
		read,
		zoom,
		report,
		artifact,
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
		tabMenu,
		get tabs() {
			const filePaths = tabs.open
				.map((tab) => targetPath(tab.target))
				.filter((path): path is string => path !== undefined);
			const labels = new Map(
				tabLabels(filePaths).map((entry) => [entry.path, entry]),
			);
			return tabs.open.map((tab) => {
				if (isVirtual(tab.target)) {
					const name = virtualName(tab.target);
					return {
						id: targetKey(tab.target),
						name,
						detail: tabDetail(tab.target),
						title: name,
						// An artifact's icon is its file type's.
						icon: tab.target.kind === "artifact" ? tab.target.file : name,
						active: targetKey(tab.target) === tabs.active,
						italic: tab.preview,
						struck: false,
						dot: undefined,
					};
				}
				const path = tab.target.path;
				const label = labels.get(path);
				return {
					id: targetKey(tab.target),
					name: label?.name ?? path,
					detail: tabDetail(tab.target) ?? label?.folder,
					title: path,
					icon: path,
					active: targetKey(tab.target) === tabs.active,
					italic: tab.preview,
					struck:
						usesFile(tab.target) && documents.get(path)?.disk === "deleted",
					dot:
						usesFile(tab.target) && documents.isDirty(path)
							? "unsaved"
							: undefined,
				};
			});
		},
		// The file on screen, if a tab is open.
		get active() {
			return selectedTarget === undefined
				? undefined
				: {
						path: targetPath(selectedTarget),
						target: selectedTarget,
						document: active,
					};
		},
		get closing() {
			return closing;
		},
		get closingPath() {
			const target = tabs.open.find(
				(tab) => targetKey(tab.target) === closing,
			)?.target;
			return target === undefined ? undefined : targetPath(target);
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
			if (target !== undefined && usesFile(target) && (await save(target.path)))
				close(id);
			else stopClosing();
		},
		discardAndClose: close,
		keepOpen() {
			stopClosing();
			focusText();
		},
	};
};

export type EditorPanelController = ReturnType<typeof createEditorPanel>;
