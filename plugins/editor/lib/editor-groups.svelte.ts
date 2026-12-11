import { errorMessage } from "@yaa/contracts/errors";
import type { Disposable } from "@yaa/contracts/protocol";
import type { EditorTarget } from "@yaa/contracts/worktree-files";
import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import { onDestroy } from "svelte";
import * as z from "zod";
import { createDocuments } from "./documents.svelte.ts";
import { draft, readStored } from "./stored.ts";

// The editor panel's groups (docs/decisions/0121-editor-split.md): one, or
// two side by side once the panel is split, each with its own tabs and views
// (editor-panel.svelte.ts). They share the files' texts, so a file open in
// both is one text, and the panel's commands, which go to the group that last
// had focus.

export type GroupKey = "first" | "second";

const other = (key: GroupKey): GroupKey =>
	key === "first" ? "second" : "first";

// What the groups keep of the split: whether there is one, and how wide the
// first group is, in pixels, once it was dragged.
const splitState = z.object({
	open: z.boolean(),
	width: z.number().nullable(),
});
type SplitState = z.infer<typeof splitState>;
const NO_SPLIT: SplitState = { open: false, width: null };

// The narrowest a group gets.
export const GROUP_MIN_PX = 200;

// What a group tells the panel of itself once it is made.
export type GroupMember = {
	// The files its tabs show.
	paths(): readonly string[];
	// What its tabs show, left to right.
	targets(): readonly EditorTarget[];
	// What the tab a command acts on shows.
	target(): EditorTarget | undefined;
	focus(): void;
};

export const createEditorGroups = (panel: PanelContext) => {
	let split = $state.raw<SplitState>(NO_SPLIT);
	let current = $state<GroupKey>("first");
	let failure = $state<string>();
	const fail = (reason: unknown) => {
		failure = errorMessage(reason);
	};
	const members = new Map<GroupKey, GroupMember>();
	const edited = new Map<GroupKey, (path: string) => void>();
	const openers = new Map<GroupKey, (document: OpenDocument) => void>();
	const closers = new Map<GroupKey, () => boolean>();
	// What a group that is not there yet is to open once it is.
	const waiting = new Map<GroupKey, OpenDocument[]>();

	const documents = createDocuments({
		panel,
		edited: (path) => {
			for (const tell of edited.values()) tell(path);
		},
		fail,
	});
	onDestroy(documents.dispose);
	const follow = panel.files.watch(() => {
		documents.sync().catch(fail);
	});
	follow.started().catch(fail);
	onDestroy(() => follow.dispose());

	const keep = (next: SplitState) => {
		split = next;
		panel.storage.set("split", next).catch(fail);
		// A later split starts without the tabs of this one.
		if (!next.open) panel.storage.set("second.tabs", undefined).catch(fail);
	};
	// Unsaved text comes back before any group shows a file.
	const ready = Promise.all([
		readStored(panel.storage, "drafts", z.array(draft), []),
		readStored(panel.storage, "split", splitState, NO_SPLIT),
	]).then(([drafts, kept]) => {
		documents.restore(drafts);
		split = kept;
	});
	ready.catch(fail);

	// The group commands and files go to: the one that last had focus, while
	// it is there.
	const target = (): GroupKey =>
		members.has(current) ? current : other(current);

	const openIn = (key: GroupKey, document: OpenDocument) => {
		const open = openers.get(key);
		if (open === undefined) {
			waiting.set(key, [...(waiting.get(key) ?? []), document]);
		} else open(document);
	};

	// A command of the groups is registered with the panel once, for as long
	// as a group has it, and runs in the group that has focus.
	const handlers = new Map<string, Map<GroupKey, () => void>>();
	const registered = new Map<string, Disposable>();
	const register = (
		key: GroupKey,
		command: string,
		handler: () => void,
	): Disposable => {
		const ofGroups = handlers.get(command) ?? new Map<GroupKey, () => void>();
		handlers.set(command, ofGroups);
		ofGroups.set(key, handler);
		if (!registered.has(command)) {
			registered.set(
				command,
				panel.commands.register(command, () => {
					(ofGroups.get(target()) ?? ofGroups.get(other(target())))?.();
				}),
			);
		}
		return {
			dispose() {
				if (ofGroups.get(key) !== handler) return;
				ofGroups.delete(key);
				if (ofGroups.size > 0) return;
				registered.get(command)?.dispose();
				registered.delete(command);
			},
		};
	};

	panel.handleOpenDocument((document) => openIn(target(), document));
	panel.handleClose(() => closers.get(target())?.() ?? false);

	// Closing the split moves the second group's tabs to the first, so no
	// file with unsaved text is let go of.
	const join = () => {
		if (!split.open) return;
		for (const tabTarget of members.get("second")?.targets() ?? []) {
			openIn("first", { target: tabTarget, keep: true, focus: false });
		}
		current = "first";
		keep({ ...split, open: false });
		members.get("first")?.focus();
	};

	// A group with no tab left closes the split.
	const emptied = (key: GroupKey) => {
		if (!split.open) return;
		// The second group's tabs become the first's.
		if (key === "first") join();
		else {
			current = "first";
			keep({ ...split, open: false });
			members.get("first")?.focus();
		}
	};

	registerCommands(panel.commands, {
		// The file goes to the other group, which is made if there is none.
		"editor.splitRight": () => {
			const from = target();
			const shown = members.get(from)?.target();
			if (shown === undefined) return;
			const to = split.open ? other(from) : "second";
			if (!split.open) keep({ ...split, open: true });
			current = to;
			openIn(to, { target: shown, keep: true });
		},
	});
	registerCommands(
		panel.commands,
		{
			"editor.closeSplit": join,
			"editor.focusOtherSide": () => {
				current = other(target());
				members.get(current)?.focus();
			},
		},
		() => split.open,
	);

	return {
		get problem() {
			return failure;
		},
		get split() {
			return split.open;
		},
		// The first group's width once it was dragged; half the panel before.
		get width() {
			return split.width;
		},
		resize(width: number) {
			split = { ...split, width };
		},
		resized() {
			panel.storage.set("split", split).catch(fail);
		},
		get current() {
			return target();
		},
		focus(key: GroupKey) {
			current = key;
		},
		splitRight: () => panel.commands.run("editor.splitRight"),
		closeSplit: join,
		// What a group is made with: the panel as that group sees it, and what
		// it shares with the other.
		group(key: GroupKey) {
			const prefix = key === "first" ? "" : "second.";
			const scoped: PanelContext = {
				...panel,
				commands: {
					...panel.commands,
					register: (command, handler) => register(key, command, handler),
				},
				storage: {
					...panel.storage,
					get: (name) => panel.storage.get(`${prefix}${name}`),
					set: (name, value) => panel.storage.set(`${prefix}${name}`, value),
				},
				// A menu's commands act in the group it opened in.
				contextMenu: (location, options) =>
					panel.contextMenu(location, {
						...options,
						open: (event) => {
							current = key;
							options?.open?.(event);
						},
					}),
				handleOpenDocument(handler) {
					openers.set(key, handler);
					for (const document of waiting.get(key) ?? []) handler(document);
					waiting.delete(key);
					return { dispose: () => openers.delete(key) };
				},
				handleClose(handler) {
					closers.set(key, handler);
					return { dispose: () => closers.delete(key) };
				},
			};
			return {
				key,
				panel: scoped,
				documents,
				ready,
				emptied: () => emptied(key),
				onEdited(tell: (path: string) => void) {
					edited.set(key, tell);
				},
				// Lets go of a file once no group shows it.
				release(path: string) {
					if (!members.get(other(key))?.paths().includes(path)) {
						documents.discard(path);
					}
				},
				join(member: GroupMember) {
					members.set(key, member);
					// What the group registered goes with it; the panel only
					// lets go of it when the panel itself closes.
					return () => {
						members.delete(key);
						edited.delete(key);
						openers.delete(key);
						closers.delete(key);
						for (const [command, ofGroups] of handlers) {
							ofGroups.delete(key);
							if (ofGroups.size > 0) continue;
							registered.get(command)?.dispose();
							registered.delete(command);
						}
						for (const path of member.paths()) {
							if (!members.get(other(key))?.paths().includes(path)) {
								documents.discard(path);
							}
						}
					};
				},
			};
		},
	};
};

export type EditorGroups = ReturnType<typeof createEditorGroups>;
export type GroupShare = ReturnType<EditorGroups["group"]>;
