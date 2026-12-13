import { basename } from "node:path";
import { PassThrough } from "node:stream";
import type { SshConnection } from "@yaa/contracts/projects";
import { KILL_AFTER_MS } from "../process-group.ts";
import type {
	Machine,
	MachineFiles,
	MachineProcess,
	ProcessEnd,
	RunOptions,
	RunResult,
} from "./machine.ts";
import { posixCommandLine } from "./posix-command.ts";
import {
	isHostName,
	parseEntries,
	parseStat,
	programScript,
	quote,
	remoteCommand,
	sshProblem,
} from "./ssh-command.ts";

// A machine reached over SSH (docs/decisions/0119-ssh-projects.md).
export type SshMachine = Machine & {
	host: string;
	connection(): SshConnection;
	// Connects when not connected; rejects with ssh's reason.
	connect(): Promise<void>;
	// Ends the connection and everything running over it.
	close(): void;
	// The host's ports forwarded to the same ports of this machine, in
	// order. A forward ends with the connection.
	forwards(): number[];
	// Rejects with ssh's reason, such as a port in use here.
	forward(port: number): Promise<void>;
	closeForward(port: number): Promise<void>;
	// Makes a socket on the host that leads to a Unix socket of this machine,
	// and answers its path there: one only the user can open, for as long as
	// the connection stands. Rejects when the host does not allow it.
	forwardSocket(path: string): Promise<string>;
	// The connection or the forwards changed.
	onChange(listener: () => void): void;
};

export type SshMachineOptions = {
	host: string;
	// The ssh program, and the machine it runs on.
	ssh: string;
	local: Machine;
	// A folder only this user can enter, for the connection's socket.
	controlDir: string;
};

// How long a host gets to answer, and how often a connection being made is
// asked whether it stands.
const CONNECT_SECONDS = 10;
const CHECK_EVERY_MS = 100;
// How long after a failed connection work fails with its reason at once.
const RETRY_AFTER_MS = 30_000;
// What a script exits with for a path that is not there.
const MISSING = 44;
const MAX_FILE_BYTES = 64 * 1024 * 1024;

// Prints a line each time the checkout's files, or what git says of them,
// changed since it last looked: a host need not have a file watcher. $1 is
// the checkout, $2 its own git folder, $3 the one its repository shares.
const WATCH = `cd -- "$1" || exit 1
last=
while :; do
	now=$({
		git --no-optional-locks status --porcelain=v2 --branch --untracked-files=all
		git ls-files -z -m -o --exclude-standard | xargs -0 -r stat -c '%Y %s'
		stat -c %Y "$2/index" "$2/HEAD" "$2/FETCH_HEAD" "$2/MERGE_HEAD" \\
			"$2/CHERRY_PICK_HEAD" "$2/REVERT_HEAD" "$2/rebase-merge" \\
			"$2/rebase-apply" "$3/packed-refs" "$3/config"
		git for-each-ref --format='%(objectname) %(refname)'
		git stash list --format=%H
	} 2>/dev/null | cksum)
	[ "$now" = "$last" ] || { echo changed; last=$now; }
	sleep 1
done`;

export const createSshMachine = ({
	host,
	ssh,
	local,
	controlDir,
}: SshMachineOptions): SshMachine => {
	if (!isHostName(host)) throw new Error(`Not a host's name: ${host}`);
	// Never a prompt: nobody would see it. One connection, which the commands
	// share; a host that stops answering is noticed within a minute.
	const options = [
		"-o",
		"BatchMode=yes",
		"-o",
		`ControlPath=${controlDir}/%C`,
		"-o",
		`ConnectTimeout=${CONNECT_SECONDS}`,
		"-o",
		"ServerAliveInterval=15",
		"-o",
		"ServerAliveCountMax=3",
	];
	const over = (script: string) => [
		...options,
		"-o",
		"ControlMaster=no",
		"--",
		host,
		remoteCommand(script),
	];

	let state: SshConnection = { state: "disconnected", problem: null };
	const forwarded = new Set<number>();
	// The host's sockets that lead to sockets here, by the path here.
	const sockets = new Map<string, Promise<string>>();
	let master: MachineProcess | undefined;
	let connecting: Promise<void> | undefined;
	let shell = "/bin/sh";
	let home = "/";
	const listeners = new Set<() => void>();
	const changed = () => {
		for (const listener of listeners) listener();
	};
	const set = (next: SshConnection) => {
		state = next;
		// Forwards are the connection's.
		if (next.state !== "connected") {
			forwarded.clear();
			sockets.clear();
		}
		changed();
	};
	const forwardOf = (port: number) => `127.0.0.1:${port}:localhost:${port}`;

	const stands = async () =>
		(await local.run(ssh, [...options, "-O", "check", "--", host])).code === 0;

	const open = async () => {
		set({ state: "connecting", problem: null });
		const started = local.start(ssh, [
			...options,
			"-o",
			"ControlMaster=yes",
			"-N",
			"--",
			host,
		]);
		started.stdin.end();
		master = started;
		let said = "";
		started.stderr.setEncoding("utf8").on("data", (chunk: string) => {
			said = `${said}${chunk}`.slice(-4000);
		});
		let ended = false;
		void started.ended.then(({ failed }) => {
			ended = true;
			if (master !== started) return;
			master = undefined;
			set({
				state: "disconnected",
				problem: failed ?? sshProblem(said || "The connection closed"),
			});
		});
		while (!ended && !(await stands())) {
			await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
		}
		if (ended) throw new Error(state.problem ?? "The connection closed");
		const about = await local.run(
			ssh,
			over('printf "%s\\n%s\\n" "$HOME" "$SHELL"'),
		);
		const [homeThere = "", shellThere = ""] = about.stdout
			.toString()
			.split("\n");
		home = homeThere || "/";
		shell = shellThere || "/bin/sh";
		set({ state: "connected", problem: null });
	};

	// When the last try to connect failed.
	let failedAt = 0;
	const connect = () => {
		if (state.state === "connected") return Promise.resolve();
		connecting ??= open()
			.catch((error: unknown) => {
				failedAt = Date.now();
				throw error;
			})
			.finally(() => {
				connecting = undefined;
			});
		return connecting;
	};
	// Connected for work that needs it. A host that just refused is not
	// asked again by everything that would use it: reconnecting is asked for.
	const ready = () =>
		state.state === "disconnected" &&
		state.problem !== null &&
		Date.now() - failedAt < RETRY_AFTER_MS
			? Promise.reject(new Error(state.problem))
			: connect();

	const run = async (
		command: string,
		args: readonly string[],
		{ cwd, env, ...rest }: RunOptions = {},
	): Promise<RunResult> => {
		await ready();
		const result = await local.run(
			ssh,
			over(programScript({ command, args, cwd, env })),
			rest,
		);
		// ssh's own failure, such as a connection lost under way.
		if (result.code === 255) throw new Error(sshProblem(result.stderr));
		return result;
	};

	const script = (text: string, args: readonly string[], rest?: RunOptions) =>
		run("sh", ["-c", text, "sh", ...args], rest);

	const start: Machine["start"] = (command, args, { cwd, env } = {}) => {
		const stdin = new PassThrough();
		const stdout = new PassThrough();
		const stderr = new PassThrough();
		let remote: MachineProcess | undefined;
		// The process group there, once the program has said it.
		let group: string | undefined;
		let stopped = false;
		let killing: NodeJS.Timeout | undefined;
		const signal = (name: "TERM" | "KILL") => {
			if (group === undefined) return;
			void local
				.run(
					ssh,
					over(
						`kill -s ${name} -- -${group} 2>/dev/null || kill -s ${name} ${group}`,
					),
				)
				.catch(() => undefined);
		};
		const kill = () => {
			stopped = true;
			signal("KILL");
			remote?.kill();
		};

		const work = async (): Promise<ProcessEnd> => {
			await ready();
			if (stopped) return { code: null, signal: "SIGTERM", failed: undefined };
			// A session of its own where the host can make one, so the group can
			// be ended whole; its first line says which. setsid waits, so the
			// program's exit code comes back.
			const inner = `echo $$; ${programScript({ command, args, cwd, env })}`;
			const started = local.start(
				ssh,
				over(
					`S=$(command -v setsid) && S="$S -w"; exec $S sh -c ${quote(inner)}`,
				),
			);
			remote = started;
			stdin.pipe(started.stdin);
			started.stderr.pipe(stderr);
			let said = "";
			stderr.on("data", (chunk: Buffer) => {
				said = `${said}${chunk.toString()}`.slice(-4000);
			});
			let head = Buffer.alloc(0);
			started.stdout.on("data", (chunk: Buffer) => {
				if (group !== undefined) {
					stdout.write(chunk);
					return;
				}
				head = Buffer.concat([head, chunk]);
				const end = head.indexOf("\n");
				if (end === -1) return;
				group = head.subarray(0, end).toString().trim();
				stdout.write(head.subarray(end + 1));
				if (stopped) signal("TERM");
			});
			const end = await started.ended;
			clearTimeout(killing);
			stdout.end();
			return end.failed === undefined && end.code === 255 && group === undefined
				? { ...end, failed: sshProblem(said) }
				: end;
		};

		return {
			stdin,
			stdout,
			stderr,
			ended: work().catch((error: unknown) => {
				stdout.end();
				return {
					code: null,
					signal: null,
					failed: error instanceof Error ? error.message : String(error),
				};
			}),
			stop() {
				if (stopped) return;
				stopped = true;
				signal("TERM");
				killing = setTimeout(kill, KILL_AFTER_MS);
			},
			kill,
		};
	};

	// Undefined when the script says the path is not there.
	const found = async (
		text: string,
		args: readonly string[],
		rest?: RunOptions,
	) => {
		const { code, stdout, stderr } = await script(text, args, rest);
		if (code === MISSING) return undefined;
		if (code !== 0) throw new Error(stderr.trim() || `ended with code ${code}`);
		return stdout;
	};
	const done = async (
		text: string,
		args: readonly string[],
		rest?: RunOptions,
	) => {
		await found(text, args, rest);
	};

	const files: MachineFiles = {
		stat: async (path) => {
			const out = await found(
				`[ -e "$1" ] || exit ${MISSING}; stat -L -c '%F/%s/%Y' -- "$1"`,
				[path],
			);
			return out && parseStat(out.toString());
		},
		lstat: async (path) => {
			const out = await found(
				`[ -e "$1" ] || [ -L "$1" ] || exit ${MISSING}; stat -c '%F/%s/%Y' -- "$1"`,
				[path],
			);
			return out && parseStat(out.toString());
		},
		realpath: async (path) =>
			(await found(`[ -e "$1" ] || exit ${MISSING}; realpath -- "$1"`, [path]))
				?.toString()
				.replace(/\n$/, ""),
		read: (path) =>
			found(`[ -e "$1" ] || exit ${MISSING}; cat -- "$1"`, [path], {
				maxBuffer: MAX_FILE_BYTES,
			}),
		write: (path, bytes, { exclusive = false } = {}) =>
			done(`${exclusive ? "set -C; " : ""}cat > "$1"`, [path], {
				input: bytes,
			}),
		makeFolder: (path) => done('mkdir -p -- "$1"', [path]),
		list: async (path) => {
			const out = await found(
				`[ -d "$1" ] || exit ${MISSING}; find "$1/" -mindepth 1 -maxdepth 1 -printf '%y %f\\0'`,
				[path],
				{ maxBuffer: MAX_FILE_BYTES },
			);
			return out && parseEntries(out.toString());
		},
		rename: (from, to) => done('mv -T -- "$1" "$2"', [from, to]),
		remove: (path) => done('rm -r -- "$1"', [path]),
		copy: (from, to) =>
			done('mkdir -p -- "$(dirname -- "$2")" && cp -RP -- "$1" "$2"', [
				from,
				to,
			]),
	};

	return {
		host,
		connection: () => state,
		connect,
		close() {
			const ending = master;
			master = undefined;
			ending?.kill();
			set({ state: "disconnected", problem: null });
		},
		forwards: () => [...forwarded].sort((a, b) => a - b),
		async forward(port) {
			await ready();
			if (forwarded.has(port)) return;
			const asked = await local.run(ssh, [
				...options,
				"-O",
				"forward",
				"-L",
				forwardOf(port),
				"--",
				host,
			]);
			// The reason goes to the connection's own output: mostly the port
			// is taken here.
			if (asked.code !== 0) {
				throw new Error(
					`Port ${port} cannot be forwarded; it may be in use on this machine`,
				);
			}
			forwarded.add(port);
			changed();
		},
		async closeForward(port) {
			if (!forwarded.delete(port)) return;
			changed();
			await local.run(ssh, [
				...options,
				"-O",
				"cancel",
				"-L",
				forwardOf(port),
				"--",
				host,
			]);
		},
		async forwardSocket(path) {
			await ready();
			const known = sockets.get(path);
			if (known !== undefined) return known;
			const made = (async () => {
				// A folder of its own, which only the user can enter.
				const folder = await found(
					'mktemp -d "${TMPDIR:-/tmp}/yaa-XXXXXX"',
					[],
				);
				const there = `${folder?.toString().trim()}/socket`;
				const asked = await local.run(ssh, [
					...options,
					"-O",
					"forward",
					"-R",
					`${there}:${path}`,
					"--",
					host,
				]);
				if (asked.code !== 0) {
					throw new Error(`${host} does not forward a socket to this machine`);
				}
				return there;
			})();
			sockets.set(path, made);
			made.catch(() => {
				if (sockets.get(path) === made) sockets.delete(path);
			});
			return made;
		},
		onChange(listener) {
			listeners.add(listener);
		},
		run,
		start,
		files,
		get shell() {
			return shell;
		},
		commandLine: (command, options) =>
			posixCommandLine(shell, command, options),
		get home() {
			return home;
		},
		// A local pseudo-terminal runs ssh, which asks the host for one.
		pty({ shell: program, args = [], cwd, env, cols, rows }) {
			const pty = local.pty({
				shell: ssh,
				args: [
					...options,
					"-o",
					"ControlMaster=no",
					"-tt",
					"--",
					host,
					remoteCommand(programScript({ command: program, args, cwd, env })),
				],
				cwd: local.home,
				env: {},
				cols,
				rows,
			});
			return {
				...pty,
				title: () => basename(program),
				// The host does not say where its shell is.
				cwd: () => undefined,
			};
		},
		async watchTree({ root, gitDirs, onChange, onError }) {
			let closed = false;
			let watching: MachineProcess | undefined;
			let running = false;
			// Whether changes may have gone unseen: the host was not connected.
			let missed = state.state !== "connected";
			const watch = async () => {
				const dirs = await gitDirs();
				if (closed) return;
				let first = true;
				watching = start("sh", [
					"-c",
					WATCH,
					"sh",
					root,
					dirs.own,
					dirs.common,
				]);
				watching.stdin.end();
				watching.stdout.on("data", () => {
					if (closed) return;
					// The first line is what was there to begin with.
					if (!first) onChange();
					else if (missed) onChange();
					first = false;
					missed = false;
				});
				const { failed, code } = await watching.ended;
				if (!closed) {
					throw new Error(failed ?? `Watching ended with code ${code}`);
				}
			};
			// Watches while the host is connected, from each connection on.
			const begin = () => {
				if (closed || running || state.state !== "connected") return;
				running = true;
				watch().catch((error: unknown) => {
					running = false;
					missed = true;
					if (!closed) onError(error);
				});
			};
			listeners.add(begin);
			begin();
			return {
				close() {
					closed = true;
					listeners.delete(begin);
					watching?.stop();
				},
			};
		},
	};
};
