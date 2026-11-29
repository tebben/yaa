import { errorMessage } from "@yaa/contracts/errors";
import type {
	GitAction,
	GitChange,
	GitSection,
} from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { changeRows } from "./change-rows.ts";

const SECTIONS: readonly GitSection[] = ["staged", "unstaged"];

export const createGitPanel = (panel: PanelContext) => {
	// Undefined until core has answered once.
	let changes = $state.raw<GitChange[]>();
	let problem = $state<string>();
	let message = $state("");
	let busy = $state(false);
	let generating = $state(false);
	let tree = $state(true);
	// The sections and folders that are folded, as `section` or `section/path`.
	const closed = new SvelteSet<string>();
	// The discard that waits for an answer, and the row it was asked from.
	let confirm = $state.raw<{
		section: GitSection;
		paths: string[];
		from: number;
	}>();
	let reading: Promise<void> | undefined;
	let again = false;
	const refresh = () => {
		if (reading !== undefined) {
			again = true;
			return reading;
		}
		reading = (async () => {
			try {
				do {
					again = false;
					const unwatched = await watching.started().then(
						() => undefined,
						(error: unknown) =>
							`Not updating on changes: ${errorMessage(error)}`,
					);
					changes = await panel.git.changes();
					problem = unwatched;
				} while (again);
			} catch (error) {
				problem = errorMessage(error);
			} finally {
				reading = undefined;
			}
		})();
		return reading;
	};
	const watching = panel.files.watch(() => void refresh());
	void refresh();

	const run = async (task: () => Promise<void>) => {
		if (busy) return;
		busy = true;
		problem = undefined;
		try {
			await task();
			await refresh();
		} catch (error) {
			problem = errorMessage(error);
		} finally {
			busy = false;
		}
	};
	// The changes' rows, which the list keys move between.
	let list: HTMLElement | undefined;
	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-section]") ??
			[]),
	];
	const focused = () =>
		buttons().findIndex((button) => button === document.activeElement);
	const focusRow = (index: number) =>
		buttons()[Math.min(Math.max(index, 0), buttons().length - 1)]?.focus({
			focusVisible: true,
		});
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
		// The commit message keeps its arrows.
		enabled: () => !(document.activeElement instanceof HTMLTextAreaElement),
	});

	const ofSection = (section: GitSection) =>
		(changes ?? []).filter((change) => change[section] !== null);
	const rows = (section: GitSection) =>
		changeRows(
			changes ?? [],
			section,
			tree,
			(folder) => !closed.has(`${section}/${folder}`),
		);
	const toggle = (key: string) => {
		if (!closed.delete(key)) closed.add(key);
	};
	// The row with focus, and the section it is in.
	const current = () => {
		const { section, path } = buttons()[focused()]?.dataset ?? {};
		const of = SECTIONS.find((known) => known === section);
		if (of === undefined) return undefined;
		const row = rows(of).find((row) => row.path === path);
		return row && { section: of, row };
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
	const commit = () => {
		if (ofSection("staged").length === 0 || message.trim() === "") return;
		void run(async () => {
			await panel.git.commit(message);
			message = "";
		});
	};
	const hasChanges = () => (changes?.length ?? 0) > 0;
	// Writes the message from the changes, with what is typed as a hint. The
	// panel stays usable meanwhile: a model takes seconds.
	const generate = async () => {
		if (generating || !hasChanges()) return;
		generating = true;
		problem = undefined;
		try {
			message = await panel.git.generateMessage(message);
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
	const cancelDiscard = () => {
		const at = confirm?.from ?? 0;
		confirm = undefined;
		void tick().then(() => focusRow(at));
	};
	const askDiscard = (section: GitSection, paths: string[]) => {
		confirm = { section, paths, from: focused() };
	};
	const toggleTree = () => {
		tree = !tree;
	};

	const commands: Record<string, () => void> = {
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
		"git.commit": commit,
		"git.generate": () => void generate(),
		"git.toggleView": toggleTree,
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	// Registered only while the question shows, so Escape is free otherwise.
	$effect(() => {
		if (confirm === undefined) return;
		const cancel = panel.commands.register("git.cancel", cancelDiscard);
		return () => cancel.dispose();
	});

	return {
		get loaded() {
			return changes !== undefined;
		},
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
		count: (section: GitSection) => ofSection(section).length,
		get canCommit() {
			return !busy && ofSection("staged").length > 0 && message.trim() !== "";
		},
		get generating() {
			return generating;
		},
		get canGenerate() {
			return !generating && hasChanges();
		},
		generate: () => void generate(),
		get problem() {
			return problem;
		},
		get busy() {
			return busy;
		},
		get tree() {
			return tree;
		},
		rows,
		isOpen: (section: GitSection) => !closed.has(section),
		toggleSection: (section: GitSection) => toggle(section),
		toggleFolder: (section: GitSection, path: string) =>
			toggle(`${section}/${path}`),
		toggleTree,
		open(section: GitSection, path: string, focus: boolean, keep = false) {
			panel.openDocument({
				target: { kind: "diff", path, section },
				keep,
				focus,
			});
		},
		get message() {
			return message;
		},
		set message(value: string) {
			message = value;
		},
		get confirm() {
			return confirm;
		},
		stage(paths: string[]) {
			change("stage", "unstaged", paths);
		},
		unstage(paths: string[]) {
			change("unstage", "staged", paths);
		},
		askDiscard,
		askDiscardAll: (section: GitSection) =>
			askDiscard(section, allPaths(section)),
		cancelDiscard,
		stageAll,
		unstageAll: () => moveAll("unstage"),
		discard() {
			if (confirm === undefined) return;
			const { section, paths } = confirm;
			confirm = undefined;
			change("discard", section, paths);
		},
		commit,
	};
};

export type GitPanelController = ReturnType<typeof createGitPanel>;
