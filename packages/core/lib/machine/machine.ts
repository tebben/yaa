import type { Readable, Writable } from "node:stream";
import type { TerminalSize } from "@yaa/contracts/terminals";

// Variables set on top of the machine's own environment.
export type MachineEnv = Readonly<Record<string, string>>;

export type RunOptions = {
	cwd?: string;
	env?: MachineEnv;
	// Written to the program's standard input, which then ends.
	input?: string | Uint8Array;
	// The most output kept; a program that writes more is ended and the run
	// rejects.
	maxBuffer?: number;
};

// How a program that ran to its end left: git and other programs say what
// went wrong on stderr, with a code other than 0.
export type RunResult = { code: number; stdout: Buffer; stderr: string };

export type StartOptions = {
	cwd?: string;
	env?: MachineEnv;
};

// How a started program ended; `failed` when it could not start.
export type ProcessEnd = {
	code: number | null;
	signal: string | null;
	failed: string | undefined;
};

// A program that runs until it ends or is stopped, leading a process group
// of its own, so stopping reaches everything it started.
export type MachineProcess = {
	stdin: Writable;
	stdout: Readable;
	stderr: Readable;
	ended: Promise<ProcessEnd>;
	// Asks the group to end, and kills it when it has not after a while.
	stop(): void;
	// Ends the group without waiting.
	kill(): void;
};

// A program running in a pseudo-terminal.
export type Pty = {
	write(data: string): void;
	resize(size: TerminalSize): void;
	// A paused program blocks once the pseudo-terminal's buffer is full.
	pause(): void;
	resume(): void;
	kill(): void;
	// Signals the program and what it started that stayed in its group.
	signal(name: NodeJS.Signals): void;
	onData(listener: (data: string) => void): void;
	onExit(listener: (exit: Exit) => void): void;
	// The program in the foreground.
	title(): string;
	// The shell's working directory, where the system tells it.
	cwd(): string | undefined;
};

// How a program ended: its exit code, or the number of the signal that ended
// it.
export type Exit = { code: number; signal: number | undefined };

export type SpawnPty = (
	options: TerminalSize & {
		shell: string;
		args?: string[];
		cwd: string;
		env: MachineEnv;
	},
) => Pty;

// A program and its arguments.
export type CommandLine = { program: string; args: string[] };

export type TreeWatcher = { close(): void };

export type TreeWatcherOptions = {
	root: string;
	// The folder of the checkout's index and HEAD, and the one of the refs it
	// shares with the repository's other checkouts. Asked each time watching
	// starts, which on an SSH host is after every connection.
	gitDirs(): Promise<{ own: string; common: string }>;
	// The ignored folders, relative to the root, each ending with `/`.
	ignored(): Promise<readonly string[]>;
	// Files or git's view of them changed since the last call.
	onChange(): void;
	onError(error: unknown): void;
};

export type FileKind = "file" | "folder" | "link" | "other";

export type FileStat = { kind: FileKind; size: number; mtimeMs: number };

// A machine's files, by absolute path. What is asked of a path that is not
// there answers undefined; anything else that goes wrong rejects.
export type MachineFiles = {
	// What a path leads to, following links.
	stat(path: string): Promise<FileStat | undefined>;
	// What is at a path, a link as itself.
	lstat(path: string): Promise<FileStat | undefined>;
	// The path with every link in it followed.
	realpath(path: string): Promise<string | undefined>;
	read(path: string): Promise<Buffer | undefined>;
	// Writes over the file, or makes it. `exclusive` rejects when something
	// is at the path.
	write(
		path: string,
		bytes: Uint8Array,
		options?: { exclusive?: boolean },
	): Promise<void>;
	// Makes the folder and the ones above it that are missing.
	makeFolder(path: string): Promise<void>;
	list(path: string): Promise<{ name: string; kind: FileKind }[] | undefined>;
	rename(from: string, to: string): Promise<void>;
	// Removes a file, or a folder with all in it.
	remove(path: string): Promise<void>;
	// Copies a file, or a folder with all in it, links as links.
	copy(from: string, to: string): Promise<void>;
};

// Where a project's worktrees live and everything in them runs
// (docs/decisions/0119-ssh-projects.md): the few things core does to one.
export type Machine = {
	// Runs a program to its end. Rejects when it cannot start, is ended by a
	// signal or writes more than `maxBuffer`.
	run(
		command: string,
		args: readonly string[],
		options?: RunOptions,
	): Promise<RunResult>;
	start(
		command: string,
		args: readonly string[],
		options?: StartOptions,
	): MachineProcess;
	files: MachineFiles;
	// Starts a program in a pseudo-terminal; rejects by throwing when it
	// cannot run.
	pty: SpawnPty;
	// The user's shell, which terminals run, and home folder there.
	shell: string;
	home: string;
	// What runs a command line in a POSIX shell: setup and teardown steps,
	// tasks and workflow steps, so that one written for one system runs on
	// another. A login shell, the user's own where it is POSIX, reads the
	// startup files a terminal would. Throws when the machine has no such
	// shell.
	commandLine(command: string, options: { login: boolean }): CommandLine;
	// Reports changes to the files of a checkout that git does not ignore,
	// and to what git says of them, until closed. On an SSH host that is not
	// connected it watches from the next connection on, and reports a change
	// then, as anything may have changed meanwhile.
	watchTree(options: TreeWatcherOptions): Promise<TreeWatcher>;
};
