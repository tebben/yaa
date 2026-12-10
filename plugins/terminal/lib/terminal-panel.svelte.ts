import { errorMessage } from "@yaa/contracts/errors";
import type { Disposable } from "@yaa/contracts/protocol";
import type { Terminal } from "@yaa/contracts/terminals";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";
import type { Attachment } from "svelte/attachments";
import { neighbour, toTabs } from "./terminal-tabs.ts";
import {
	createTerminalView,
	type TerminalView,
} from "./terminal-view.svelte.ts";
import {
	type TerminalSettings,
	terminalSettings,
} from "./xterm-options.svelte.ts";

// The terminal panel: the worktree's terminals as tabs, the one on screen
// and the panel's commands. Call while the component sets up.
export const createTerminalPanel = (panel: PanelContext) => {
	// Undefined until core has listed them.
	let list = $state.raw<readonly Terminal[]>();
	let selected = $state<string>();
	let selectedDirty = false;
	let restoredSelected: string | undefined;
	const setSelected = (id: string | undefined) => {
		selected = id;
		selectedDirty = true;
		void panel.storage.set("selected", id).catch(() => undefined);
	};
	void panel.storage.get("selected").then(
		(stored) => {
			if (selectedDirty || typeof stored !== "string") return;
			restoredSelected = stored;
			if (list?.some(({ id }) => id === stored)) selected = stored;
		},
		() => undefined,
	);
	let problem = $state<string>();
	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};
	// A view per terminal shown so far, kept for its scroll and selection.
	const views = new Map<string, TerminalView>();
	// The element the view on screen is in, and the screen around it, which
	// has focus in normal mode.
	let host = $state.raw<HTMLElement>();
	let screen: HTMLElement | undefined;
	// Terminals asked for and not yet there.
	let creating = 0;
	// Focus was asked for while there was no terminal to give it to.
	let wanted = false;
	// The panel asked to close a terminal. Terminals that end otherwise, as a
	// finished worktree's do, leave the panel, which the worktrees share, open.
	let closing = false;

	// The latest settings, which come before the panel renders.
	let settings: TerminalSettings | undefined;
	panel.settings.watch((values) => {
		settings = terminalSettings.parse(values);
		for (const each of views.values()) each.configure(settings);
	});

	const view = (id: string) => {
		let found = views.get(id);
		if (found === undefined) {
			if (settings === undefined) {
				throw new Error("A terminal shows before its settings");
			}
			found = createTerminalView({
				id,
				terminals: panel.terminals,
				settings,
				fail,
				leave: () => screen?.focus(),
			});
			views.set(id, found);
		}
		return found;
	};
	// A view not yet on screen takes focus once it is.
	const select = (id: string) => {
		setSelected(id);
		view(id).focus();
	};

	// A new terminal, which takes focus when `focus` says so.
	const create = (focus: boolean) => {
		creating += 1;
		problem = undefined;
		panel.terminals
			.create()
			.then((id) => {
				if (focus) select(id);
				else setSelected(id);
			}, fail)
			.finally(() => {
				creating -= 1;
			});
	};

	panel.terminals.watch((next) => {
		const first = list === undefined;
		const before = list ?? [];
		const there = new Set(next.map(({ id }) => id));
		for (const [id, gone] of views) {
			if (there.has(id)) continue;
			// Focus goes on to the terminal that takes its place.
			wanted ||= gone.element.contains(document.activeElement);
			views.delete(id);
			gone.dispose();
		}
		list = next;
		if (
			first &&
			!selectedDirty &&
			restoredSelected !== undefined &&
			there.has(restoredSelected)
		) {
			selected = restoredSelected;
		} else if (selected === undefined || !there.has(selected)) {
			// A terminal just asked for may be selected before it is listed.
			if (selected === undefined || before.some(({ id }) => id === selected)) {
				selected = neighbour(before, next, selected);
			}
		}
		if (next.length > 0) closing = false;
		// A panel opens onto a terminal, and closes with its last one.
		if (first && next.length === 0 && creating === 0) {
			create(wanted);
			wanted = false;
		} else if (closing && next.length === 0 && creating === 0) {
			closing = false;
			panel.close();
		} else if (wanted && selected !== undefined) {
			wanted = false;
			select(selected);
		}
	});

	panel.handleShowTerminal(select);

	// Runs `task` for the terminal on screen.
	const onSelected = (task: (id: string) => void) => () => {
		if (selected !== undefined) task(selected);
	};
	const close = (id: string) => {
		closing = true;
		panel.terminals.close(id).catch((reason: unknown) => {
			closing = false;
			fail(reason);
		});
	};
	const cycle = (step: 1 | -1) => {
		if (list === undefined || list.length === 0) return;
		const index = list.findIndex(({ id }) => id === selected);
		const next = list.at((index + step) % list.length);
		if (next !== undefined) select(next.id);
	};
	const commands: Record<string, () => void> = {
		"terminal.focus": () => {
			if (selected !== undefined) select(selected);
			else if (list?.length === 0 && creating === 0) create(true);
			else wanted = true;
		},
		"terminal.new": () => create(true),
		"terminal.close": onSelected(close),
		"terminal.next": () => cycle(1),
		"terminal.previous": () => cycle(-1),
		"terminal.copy": onSelected((id) => {
			const text = view(id).selection();
			if (text !== "") panel.copy(text).catch(fail);
		}),
		// New issue from selection: the output quoted as a log
		// (docs/spec/04-connectors.md, Entry points).
		"terminal.newIssue": onSelected((id) => {
			const text = view(id).selection();
			if (text !== "") {
				panel.newIssue.open({ kind: "log", title: "Terminal output", text });
			}
		}),
		"terminal.clear": onSelected((id) => view(id).clear()),
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}

	$effect(() => {
		if (host === undefined) return;
		if (selected === undefined) {
			host.replaceChildren();
			return;
		}
		const shown = view(selected);
		// Focus may be waiting on the panel itself, as after the panel bar opened it.
		// Focus on the screen itself is normal mode, which stays.
		const waiting =
			document.activeElement !== document.body &&
			document.activeElement !== screen &&
			document.activeElement?.contains(host);
		host.replaceChildren(shown.element);
		if (waiting) shown.focus();
	});
	onDestroy(() => {
		for (const each of views.values()) each.dispose();
		views.clear();
	});

	const mount: Attachment<HTMLElement> = (element) => {
		host = element;
		return () => {
			host = undefined;
		};
	};

	// In normal mode no key reaches the program, and Enter, I or a click goes
	// back to insert mode.
	const attach: Attachment<HTMLElement> = (element) => {
		screen = element;
		const insert = onSelected((id) => view(id).focus());
		// Registered only in normal mode, so Enter on a tab stays the tab's.
		let registered: Disposable | undefined;
		const leftNormal = () => {
			registered?.dispose();
			registered = undefined;
		};
		const listening = new AbortController();
		const { signal } = listening;
		element.addEventListener(
			"focusin",
			(event) => {
				if (event.target !== element) leftNormal();
				else registered ??= panel.commands.register("terminal.insert", insert);
			},
			{ signal },
		);
		element.addEventListener(
			"focusout",
			(event) => {
				if (event.target === element) leftNormal();
			},
			{ signal },
		);
		// A click beside the terminal's text goes in too.
		element.addEventListener(
			"pointerdown",
			(event) => {
				if (event.target === element || event.target === host) {
					event.preventDefault();
					insert();
				}
			},
			{ signal },
		);
		return () => {
			listening.abort();
			leftNormal();
			screen = undefined;
		};
	};

	return {
		attach,
		mount,
		// The terminal on screen's text, for flash jump.
		jumpText: panel.jumpText(() =>
			selected === undefined ? undefined : views.get(selected)?.jumpText(),
		),
		// The terminal's context menu, on the screen around it.
		menu: panel.contextMenu("terminal.screen", {
			mark: false,
			keys: () => ({
				"terminal.selection":
					selected !== undefined && view(selected).selection() !== "",
			}),
		}),
		get tabs() {
			return toTabs(list ?? [], panel.worktree.path, selected);
		},
		get empty() {
			return list?.length === 0;
		},
		get problem() {
			return problem;
		},
		select,
		close,
		create: () => create(true),
	};
};

export type TerminalPanelController = ReturnType<typeof createTerminalPanel>;
