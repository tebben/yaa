import type { CoreEvent, StepPhase } from "@yaa/contracts/core-events";
import { errorMessage } from "@yaa/contracts/errors";
import type { Logger } from "@yaa/contracts/log";
import { worktreeStepsPath } from "@yaa/contracts/worktree-steps";
import type { GitService } from "../git/git-service.ts";
import type { TaskTerminal, Terminals } from "../terminals/terminals.ts";
import { type CopyFiles, copyFiles } from "./copy-files.ts";
import { type ReadSteps, readSteps } from "./read-steps.ts";

export type StepsTarget = {
	// The worktree's id, its stable index and its folder.
	worktree: string;
	index: number;
	path: string;
	// The project's main checkout, which holds the steps and the files.
	checkout: string;
};

export type SetupState = "none" | "running" | "failed";

export type SetupStatus = {
	state: Promise<SetupState>;
	done: Promise<{ problem?: string }>;
};

export type StepsRunner = {
	// Copies the files and runs the setup commands. A failure is logged and
	// recorded as an event; it is also given back.
	setup(target: StepsTarget): Promise<{ problem?: string }>;
	// The latest setup run for `worktree`, if any has started.
	setupStatus(worktree: string): SetupStatus | undefined;
	// Stops a setup still running, then runs the teardown commands.
	teardown(target: StepsTarget): Promise<{ problem?: string }>;
	// Ends what runs for the worktree, resolving once it has.
	stop(worktree: string): Promise<void>;
	// For the core's exit: ends everything and records it before returning.
	shutdown(): void;
};

type StepsRunnerOptions = {
	git: Pick<GitService, "untracked">;
	// Where each run shows what it does and runs its commands.
	terminals: Pick<Terminals, "task">;
	events: { append(event: CoreEvent): void };
	log: Logger;
	read?: ReadSteps;
	copy?: CopyFiles;
};

// How much of a failed step's output its event keeps.
const KEPT_LINES = 20;

// The step under way: what it is called and the last lines it wrote.
type Step = { name: string; output: string[] };

type Run = {
	phase: StepPhase;
	step: Step;
	// Whether the file has steps for this phase, once it is read.
	started: boolean;
	// Where it shows what it does, once it has something to show.
	terminal: TaskTerminal | undefined;
	abort: AbortController;
	done: Promise<{ problem?: string }>;
};

// A worktree's setup and teardown (docs/spec/02-worktrees.md), one run per
// worktree at a time, each in a terminal of the worktree named after its
// phase. Each step is logged with the worktree.
export const createStepsRunner = ({
	git,
	terminals,
	events,
	log,
	read = readSteps,
	copy = copyFiles,
}: StepsRunnerOptions): StepsRunner => {
	const running = new Map<string, Run>();
	const latestSetup = new Map<string, SetupStatus>();
	let closed = false;

	const failed = (
		worktree: string,
		{ phase, step }: Pick<Run, "phase" | "step">,
		reason: string,
	) => {
		log.forWorktree(worktree).error(`${phase} failed: ${reason}`, {
			phase,
			step: step.name,
		});
		events.append({
			type: "worktree.steps.failed",
			worktree,
			phase,
			step: step.name,
			reason,
			output: step.output,
		});
	};

	const perform = async (
		target: StepsTarget,
		current: Run,
		resolveState?: (state: SetupState) => void,
	) => {
		const { phase } = current;
		const { worktree } = target;
		const { signal } = current.abort;
		const steps = await read(target.checkout);
		const copies = phase === "setup" && steps.copy.length > 0;
		if (!copies && steps[phase].length === 0) {
			resolveState?.("none");
			return;
		}
		current.started = true;
		resolveState?.("running");
		events.append({ type: "worktree.steps.started", worktree, phase });
		const terminal = terminals.task(worktree, phase);
		current.terminal = terminal;
		const begin = (name: string) => {
			signal.throwIfAborted();
			const step: Step = { name, output: [] };
			current.step = step;
			log.forWorktree(worktree).info(`${phase}: ${name}`, {
				phase,
				step: name,
			});
			return (text: string) => {
				step.output = [...step.output, text].slice(-KEPT_LINES);
			};
		};
		if (copies) {
			const keep = begin("copy");
			const line = (text: string) => {
				keep(text);
				terminal.print(text);
			};
			const paths = await git.untracked(target.checkout, steps.copy);
			if (paths.length === 0) line("No untracked files match");
			await copy({
				from: target.checkout,
				to: target.path,
				paths,
				signal,
				copied: (path) => line(`Copied ${path}`),
				kept: (path) => line(`Kept ${path}, which the worktree has already`),
			});
		}
		for (const command of steps[phase]) {
			const line = begin(command);
			line(`$ ${command}`);
			terminal.print(`$ ${command}`);
			const { problem } = await terminal.run({ command, signal, line });
			signal.throwIfAborted();
			if (problem !== undefined) throw new Error(problem);
		}
		events.append({ type: "worktree.steps.succeeded", worktree, phase });
	};

	const finish = (current: Run) => {
		if (current.phase === "setup" && !closed && !current.abort.signal.aborted) {
			current.terminal?.shell();
		}
	};

	// The run is on the map from the start, so a stop that comes while the
	// file is still being read reaches it.
	const start = (target: StepsTarget, phase: StepPhase) => {
		const { worktree } = target;
		let resolveState: ((state: SetupState) => void) | undefined;
		const state =
			phase === "setup"
				? new Promise<SetupState>((resolve) => {
						resolveState = resolve;
					})
				: undefined;
		const current: Run = {
			phase,
			step: { name: worktreeStepsPath, output: [] },
			started: false,
			terminal: undefined,
			abort: new AbortController(),
			done: Promise.resolve({}),
		};
		running.set(worktree, current);
		current.done = perform(target, current, resolveState).then(
			() => {
				running.delete(worktree);
				finish(current);
				return {};
			},
			(error: unknown) => {
				// Shutting down has recorded it already.
				if (closed) {
					if (!current.started) resolveState?.("failed");
					return {};
				}
				running.delete(worktree);
				if (!current.started) resolveState?.("failed");
				const reason = current.abort.signal.aborted
					? "Stopped"
					: errorMessage(error);
				current.terminal?.print(`Failed: ${reason}`);
				failed(worktree, current, reason);
				finish(current);
				return { problem: `${current.step.name}: ${reason}` };
			},
		);
		if (state !== undefined) {
			latestSetup.set(worktree, { state, done: current.done });
		}
		return current.done;
	};

	const stop = async (worktree: string) => {
		latestSetup.delete(worktree);
		const current = running.get(worktree);
		current?.abort.abort();
		await current?.done;
	};

	return {
		setup: (target) => start(target, "setup"),
		setupStatus: (worktree) => latestSetup.get(worktree),
		async teardown(target) {
			await stop(target.worktree);
			return start(target, "teardown");
		},
		stop,
		shutdown() {
			closed = true;
			for (const [worktree, current] of running) {
				current.abort.abort();
				if (current.started) {
					failed(worktree, current, "yaa closed while it ran");
				}
			}
			running.clear();
			latestSetup.clear();
		},
	};
};
