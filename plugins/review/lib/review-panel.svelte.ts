import type { Annotation } from "@yaa/contracts/annotations";
import { errorMessage } from "@yaa/contracts/errors";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { tick } from "svelte";

// The review panel: the worktree's annotations, what can be done with each,
// and sending the open ones. Call while the component sets up.
export const createReviewPanel = (panel: PanelContext) => {
	// Undefined until core has answered once.
	let annotations = $state.raw<readonly Annotation[]>();
	let problem = $state<string>();
	let sending = $state(false);
	// The annotation whose text is being changed, and the text so far.
	let editing = $state.raw<string>();
	let text = $state("");
	// The one whose deletion waits for an answer.
	let deleting = $state.raw<string>();
	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};
	panel.annotations.watch((next) => {
		annotations = next;
	}, fail);

	const sorted = $derived(
		(annotations ?? []).toSorted(
			(a, b) => a.path.localeCompare(b.path) || a.startLine - b.startLine,
		),
	);
	const open = $derived(sorted.filter(({ state }) => state === "open").length);

	// The annotations' rows, which the list keys move between.
	let list: HTMLElement | undefined;
	const rows = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-annotation]") ??
			[]),
	];
	// The row focus is in, its buttons included.
	const focused = () =>
		rows().findIndex((row) =>
			row.closest("li")?.contains(document.activeElement),
		);
	const focusRow = (index: number) =>
		rows()[Math.min(Math.max(index, 0), rows().length - 1)]?.focus({
			focusVisible: true,
		});
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
		// A comment being changed keeps its arrows.
		enabled: () => !(document.activeElement instanceof HTMLTextAreaElement),
	});
	const current = () => {
		const id = rows()[focused()]?.dataset["annotation"];
		return sorted.find((one) => one.id === id);
	};

	const run = (task: () => Promise<void>) => {
		problem = undefined;
		task().catch(fail);
	};

	const send = async () => {
		if (sending) return;
		sending = true;
		problem = undefined;
		try {
			await panel.annotations.send();
		} catch (error) {
			fail(error);
		} finally {
			sending = false;
		}
	};

	// Shows the lines: in the file for the new side, in the diff they are the
	// old side of otherwise.
	const show = async (one: Annotation, enter: boolean, keep: boolean) => {
		const at = { line: one.startLine };
		if (one.source === "worktree") {
			panel.openDocument({
				target: { kind: "file", path: one.path },
				at,
				keep,
				focus: enter,
			});
			return;
		}
		const section = one.source === "head" ? "staged" : "unstaged";
		const change = (await panel.git.changes()).find(
			(other) =>
				other[section] !== null &&
				(section === "staged"
					? (other.originalPath ?? other.path)
					: other.path) === one.path,
		);
		if (change === undefined) {
			throw new Error(`${one.path} has no ${section} changes any more`);
		}
		panel.openDocument({
			target: { kind: "diff", path: change.path, section },
			at: { ...at, side: "old" },
			keep,
			focus: enter,
		});
	};

	// Back to the row once what was in its place is gone.
	const refocus = (index: number) => {
		void tick().then(() => focusRow(index));
	};
	const close = () => {
		const at = sorted.findIndex(({ id }) => id === (editing ?? deleting));
		editing = undefined;
		deleting = undefined;
		refocus(at);
	};
	const edit = (one: Annotation) => {
		deleting = undefined;
		editing = one.id;
		text = one.text;
	};
	const save = () => {
		const id = editing;
		if (id === undefined || text.trim() === "") return;
		run(async () => {
			await panel.annotations.update(id, { text });
			close();
		});
	};
	const toggleResolved = ({ id, state }: Annotation) =>
		run(() =>
			panel.annotations.update(id, {
				state: state === "resolved" ? "open" : "resolved",
			}),
		);
	const askDelete = ({ id }: Annotation) => {
		editing = undefined;
		deleting = id;
	};
	const remove = (id: string) => {
		const at = sorted.findIndex((one) => one.id === id);
		run(async () => {
			await panel.annotations.remove(id);
			deleting = undefined;
			refocus(at);
		});
	};

	const onCurrent = (act: (one: Annotation) => void) => () => {
		const one = current();
		if (one !== undefined) act(one);
	};
	const commands: Record<string, () => void> = {
		"review.send": () => void send(),
		"review.edit": onCurrent(edit),
		"review.resolve": onCurrent(toggleResolved),
		"review.delete": onCurrent(askDelete),
	};
	for (const [command, handler] of Object.entries(commands)) {
		panel.commands.register(command, handler);
	}
	// Registered only while there is something to save or back out of.
	$effect(() => {
		if (editing === undefined) return;
		const command = panel.commands.register("review.save", save);
		return () => command.dispose();
	});
	$effect(() => {
		if (editing === undefined && deleting === undefined) return;
		const command = panel.commands.register("review.cancel", close);
		return () => command.dispose();
	});

	return {
		get loaded() {
			return annotations !== undefined;
		},
		get annotations() {
			return sorted;
		},
		get openCount() {
			return open;
		},
		get problem() {
			return problem;
		},
		get sending() {
			return sending;
		},
		get editing() {
			return editing;
		},
		get deleting() {
			return deleting;
		},
		get text() {
			return text;
		},
		set text(next: string) {
			text = next;
		},
		keysFor: panel.commands.keysFor,
		attachList(element: HTMLElement) {
			list = element;
			return () => {
				list = undefined;
			};
		},
		show: (one: Annotation, enter: boolean, keep = false) =>
			run(() => show(one, enter, keep)),
		send: () => void send(),
		edit,
		save,
		cancel: close,
		toggleResolved,
		askDelete,
		remove,
	};
};

export type ReviewPanelController = ReturnType<typeof createReviewPanel>;
