import type {
	GitAction,
	GitChange,
	GitSection,
} from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { tick } from "svelte";
import { gitProtocol } from "../protocol.ts";
import { changeRows } from "./change-rows.ts";

const describe = (error: unknown) =>
	error instanceof Error ? error.message : String(error);

const SECTIONS: readonly GitSection[] = ["staged", "unstaged"];

export const createGitPanel = (panel: PanelContext) => {
	const server = panel.backend(gitProtocol);
	const worktree = panel.worktree.id;
	let changes = $state.raw<GitChange[]>([]);
	let problem = $state<string>();
	let message = $state("");
	let busy = $state(false);
	let tree = $state(true);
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
					const result = await server.request("list", { worktree });
					changes = result.changes;
					problem = result.problem ?? undefined;
				} while (again);
			} catch (error) {
				problem = describe(error);
			} finally {
				reading = undefined;
			}
		})();
		return reading;
	};
	server.subscribe("changed", (event) => {
		if (event.worktree === worktree) void refresh();
	});
	server.onRestart(() => void refresh());
	void refresh();

	const run = async (task: () => Promise<void>) => {
		if (busy) return;
		busy = true;
		problem = undefined;
		try {
			await task();
			await refresh();
		} catch (error) {
			problem = describe(error);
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

	// The row with focus, and the section it is in.
	const current = () => {
		const { section, path } = buttons()[focused()]?.dataset ?? {};
		const of = SECTIONS.find((known) => known === section);
		if (of === undefined) return undefined;
		const row = changeRows(changes, of, tree).find((row) => row.path === path);
		return row && { section: of, row };
	};

	const ofSection = (section: GitSection) =>
		changes.filter((change) => change[section] !== null);
	// Focus stays where it was in the list as rows move between sections.
	const change = (action: GitAction, section: GitSection, paths: string[]) => {
		const at = focused();
		void run(async () => {
			await server.request("change", { worktree, action, section, paths });
		}).then(async () => {
			if (at < 0) return;
			await tick();
			focusRow(at);
		});
	};
	const commit = () => {
		if (ofSection("staged").length === 0 || message.trim() === "") return;
		void run(async () => {
			await server.request("commit", { worktree, message });
			message = "";
		});
	};
	const stageAll = () => {
		const paths = ofSection("unstaged").map((change) => change.path);
		if (paths.length > 0) change("stage", "unstaged", paths);
	};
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
		get changes() {
			return changes;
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
		get problem() {
			return problem;
		},
		get busy() {
			return busy;
		},
		get tree() {
			return tree;
		},
		rows(section: GitSection) {
			return changeRows(changes, section, tree);
		},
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
		cancelDiscard,
		stageAll,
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
