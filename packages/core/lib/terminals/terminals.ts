import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { errorMessage } from "@yaa/contracts/errors";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { Worktree } from "@yaa/contracts/projects";
import type { Caller } from "@yaa/contracts/server";
import type {
	Terminal,
	TerminalOutput,
	TerminalSize,
	TerminalSnapshot,
} from "@yaa/contracts/terminals";
import type { Machine, Pty } from "../machine/machine.ts";
import { createMirror } from "./mirror.ts";
import { createTaskPty, type TaskPty } from "./task-pty.ts";
import {
	createTerminalSession,
	type TerminalSession,
} from "./terminal-session.ts";
import { createTerminalStore, type TerminalRecord } from "./terminal-store.ts";

export type Terminals = {
	// Oldest first.
	list(worktree: string): Terminal[];
	create(worktree: string): string;
	// A new terminal that runs what core gives it instead of a shell, and
	// stays once that ended until closed or handed over to a shell. It does
	// not outlive the core unless handed over.
	task(worktree: string, title: string): TaskTerminal;
	// Ends the terminal's program and forgets it.
	close(id: string): void;
	// Starts the terminal's shell if it is not running. The view goes with the
	// caller's connection.
	attach(
		view: { id: string; view: string },
		size: TerminalSize,
		caller: Caller,
	): Promise<TerminalSnapshot>;
	// These do nothing for a terminal that has ended meanwhile.
	detach(id: string, view: string): void;
	ack(id: string, view: string, offset: number): void;
	write(id: string, data: string): void;
	resize(id: string, size: TerminalSize): void;
	// Ends the programs of worktrees not in use, keeping where each terminal
	// was, and forgets the task terminals of worktrees no longer listed.
	keep(worktrees: {
		listed: ReadonlySet<string>;
		inUse: ReadonlySet<string>;
	}): void;
	// For the core's exit: keeps where each terminal is and ends its program,
	// before returning.
	shutdown(): void;
	onOutput(listener: (output: TerminalOutput) => void): void;
	onChange(listener: (worktree: string) => void): void;
};

export type TaskTerminal = Pick<TaskPty, "print" | "run"> & {
	id: string;
	// Turns the task terminal into a normal shell in the worktree's folder,
	// keeping its screen.
	shell(): void;
};

// The size of a task terminal until a view gives it its own.
const TASK_SIZE: TerminalSize = { cols: 80, rows: 24 };

type TerminalsOptions = {
	db: DatabaseSync;
	worktree(id: string): Worktree;
	log: Logger;
	// The machine a worktree's folder is on.
	machineAt(
		dir: string,
	): Pick<Machine, "pty" | "shell" | "files" | "commandLine">;
	newId?: () => string;
};

// How often, at most, a running terminal's title and directory are read
// while it writes output.
const LOOK_EVERY_MS = 500;

// What a program in a terminal gets on top of the machine's environment.
const shellEnv = (index: number) => ({
	TERM: "xterm-256color",
	COLORTERM: "truecolor",
	TERM_PROGRAM: "yaa",
	YAA_WORKTREE_INDEX: String(index),
});

type Running = {
	session: TerminalSession;
	worktree: string;
	title: string;
	looking: NodeJS.Timeout | undefined;
};

// The terminals of all worktrees (docs/spec/07-editor-files-terminal.md).
// Core owns their programs; the database keeps the list and each one's
// directory, so they open there again after a restart.
export const createTerminals = ({
	db,
	worktree,
	log,
	machineAt,
	newId = randomUUID,
}: TerminalsOptions): Terminals => {
	const store = createTerminalStore(db);
	const running = new Map<string, Running>();
	// What stops each terminal's attached view waiting for its connection to
	// close, by terminal and view.
	const views = new Map<string, () => void>();
	const viewKey = (id: string, view: string) => `${id}/${view}`;
	const detach = (id: string, view: string) => {
		views.get(viewKey(id, view))?.();
		views.delete(viewKey(id, view));
		running.get(id)?.session.detach(view);
	};
	// The task terminals, which the database does not keep, oldest first.
	const tasks = new Map<string, TerminalRecord>();
	const recordOf = (id: string) => store.get(id) ?? tasks.get(id);
	const outputListeners = new Set<(output: TerminalOutput) => void>();
	const changeListeners = new Set<(worktree: string) => void>();
	let closed = false;

	const changed = (id: string) => {
		for (const listener of changeListeners) listener(id);
	};

	// Reads where the terminal is and what runs in it; true when either is new.
	const look = (id: string, terminal: Running) => {
		clearTimeout(terminal.looking);
		terminal.looking = undefined;
		const record = store.get(id);
		// A task terminal keeps its name and folder.
		if (record === undefined) return false;
		const cwd = terminal.session.cwd() ?? record.cwd;
		const title = terminal.session.title();
		if (cwd === record.cwd && title === terminal.title) return false;
		store.move(id, cwd);
		terminal.title = title;
		return true;
	};

	const stop = (id: string) => {
		const terminal = running.get(id);
		if (terminal === undefined) return;
		running.delete(id);
		clearTimeout(terminal.looking);
		terminal.session.kill();
	};

	const close = (id: string) => {
		const record = recordOf(id);
		stop(id);
		if (record === undefined) return;
		if (!tasks.delete(id)) store.remove(id);
		changed(record.worktree);
	};

	// Runs a program as the terminal with this id.
	const host = (
		id: string,
		worktree: string,
		title: string,
		pty: Pty,
		size: TerminalSize,
	) => {
		const terminal: Running = {
			worktree,
			title,
			looking: undefined,
			session: createTerminalSession({
				pty,
				mirror: createMirror(size),
				output(data, offset) {
					for (const listener of outputListeners) {
						listener({ id, data, offset });
					}
					terminal.looking ??= setTimeout(() => {
						if (look(id, terminal)) changed(terminal.worktree);
					}, LOOK_EVERY_MS);
				},
				exited() {
					// Not one that was closed, or ended with the core.
					if (closed || running.get(id) !== terminal) return;
					log
						.forWorktree(terminal.worktree)
						.info("terminal ended", { terminal: id });
					close(id);
				},
			}),
		};
		running.set(id, terminal);
		log.forWorktree(worktree).info("terminal started", { terminal: id });
		return terminal;
	};

	const recorded = (id: string) => {
		const record = store.get(id);
		if (record === undefined) throw new Error(`No terminal ${id}`);
		return record;
	};

	// The terminals whose directory is being looked for before they start.
	const starting = new Map<string, Promise<Running>>();

	const start = async (id: string, size: TerminalSize) => {
		const { path, index } = worktree(recorded(id).worktree);
		const { pty: spawn, shell, files } = machineAt(path);
		// A directory removed since leaves the terminal in the worktree's folder.
		const there = (await files.stat(recorded(id).cwd)) !== undefined;
		// Closed meanwhile: nothing is started for it.
		const record = recorded(id);
		const cwd = there ? record.cwd : path;
		const pty = spawn({ shell, cwd, env: shellEnv(index), ...size });
		return host(id, record.worktree, basename(shell), pty, size);
	};

	// The running terminal, started when it is not; asked twice at once, it
	// starts once.
	const started = (id: string, size: TerminalSize) => {
		const terminal = running.get(id);
		if (terminal !== undefined) return terminal;
		let pending = starting.get(id);
		if (pending === undefined) {
			pending = start(id, size).finally(() => starting.delete(id));
			starting.set(id, pending);
		}
		return pending;
	};

	return {
		list: (id) =>
			[
				...store.list(id),
				...[...tasks.values()].filter((task) => task.worktree === id),
			].map((record) => ({
				...record,
				title:
					running.get(record.id)?.title ??
					basename(machineAt(worktree(record.worktree).path).shell),
			})),
		task(of, title) {
			const { path, index } = worktree(of);
			const { pty: spawn, shell, commandLine } = machineAt(path);
			const id = newId();
			const taskPty = createTaskPty({
				spawn,
				commandLine,
				cwd: path,
				env: shellEnv(index),
				...TASK_SIZE,
			});
			tasks.set(id, { id, worktree: of, cwd: path });
			host(id, of, title, taskPty.pty, TASK_SIZE);
			changed(of);
			return {
				id,
				print: taskPty.print,
				run: taskPty.run,
				shell() {
					if (closed) return;
					const record = tasks.get(id);
					const terminal = running.get(id);
					if (record === undefined || terminal === undefined) return;
					try {
						if (!taskPty.shell(shell)) return;
					} catch (error) {
						log
							.forWorktree(record.worktree)
							.error("could not start shell after task", errorData(error));
						taskPty.print(`Failed to start shell: ${errorMessage(error)}`);
						return;
					}
					tasks.delete(id);
					store.add(record);
					terminal.title = basename(shell);
					changed(record.worktree);
				},
			};
		},
		create(id) {
			const created = { id: newId(), worktree: id, cwd: worktree(id).path };
			store.add(created);
			changed(id);
			return created.id;
		},
		close,
		async attach({ id, view }, size, caller) {
			const terminal = await started(id, size);
			const snapshot = terminal.session.attach(view, size);
			views.get(viewKey(id, view))?.();
			views.set(
				viewKey(id, view),
				caller.onClose(() => detach(id, view)),
			);
			return snapshot;
		},
		detach,
		ack: (id, view, offset) => running.get(id)?.session.ack(view, offset),
		write: (id, data) => running.get(id)?.session.write(data),
		resize: (id, size) => running.get(id)?.session.resize(size),
		keep({ listed, inUse }) {
			for (const [id, terminal] of running) {
				if (tasks.has(id)) {
					// An archived worktree's stay, as its teardown may run in one.
					if (!listed.has(terminal.worktree)) close(id);
					continue;
				}
				if (inUse.has(terminal.worktree)) continue;
				// An archived worktree's terminals open there again.
				if (look(id, terminal)) changed(terminal.worktree);
				stop(id);
			}
		},
		shutdown() {
			closed = true;
			for (const [id, terminal] of running) {
				try {
					look(id, terminal);
				} catch (error) {
					log
						.forWorktree(terminal.worktree)
						.error("could not keep a terminal's directory", errorData(error));
				}
				stop(id);
			}
		},
		onOutput(listener) {
			outputListeners.add(listener);
		},
		onChange(listener) {
			changeListeners.add(listener);
		},
	};
};
