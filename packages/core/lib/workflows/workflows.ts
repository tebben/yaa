import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { CoreEvent } from "@yaa/contracts/core-events";
import { errorMessage } from "@yaa/contracts/errors";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { Project } from "@yaa/contracts/projects";
import {
	type AgentChoice,
	agentChoice,
	STEP_PORTS,
	type WorkflowDefinition,
	type WorkflowScope,
	type WorkflowStep,
} from "@yaa/contracts/workflow";
import type {
	InputValue,
	RunAction,
	RunEvent,
	WorkflowEntry,
	WorkflowRun,
} from "@yaa/contracts/workflow-run";
import type { MachineFiles } from "../machine/machine.ts";
import type { WorkflowRunStore } from "../storage/workflow-run-store.ts";
import { advance } from "./advance.ts";
import { createAgentTurns } from "./agent-turns.ts";
import { holds } from "./condition.ts";
import {
	isActive,
	type LoggedRunEvent,
	type RunCore,
	reduceRun,
	replayRun,
} from "./run-state.ts";
import { type RunMeta, runView, worktreeRunState } from "./run-view.ts";
import { createStepRunners, type StepResult } from "./step-runners.ts";
import { TEMPLATES } from "./templates.ts";
import {
	keepDraft,
	PROJECT_WORKFLOWS,
	readWorkflows,
	type WorkflowFolder,
	writeWorkflow,
} from "./workflow-files.ts";
import type { WorkflowPorts, WorkflowWorktree } from "./workflow-ports.ts";

export type WorkflowsOptions = {
	store: WorkflowRunStore;
	ports: WorkflowPorts;
	// The app's workflows, on this machine.
	appDir: string;
	appFiles: MachineFiles;
	// The files of a project's machine.
	filesAt(dir: string): MachineFiles;
	// Writes a run's effect on its worktree's state to the event log.
	record(event: Extract<CoreEvent, { type: "workflow.run.state" }>): void;
	changed(run: WorkflowRun): void;
	listChanged(): void;
	// How many days ended runs are kept.
	historyDays(): number;
	log: Logger;
	now?: () => number;
};

type Entry = {
	meta: RunMeta;
	events: LoggedRunEvent[];
	core: RunCore;
	// What the run last made of its worktree's state, to write only changes.
	worktreeState: string;
};

type Execution = { token: number; abort: AbortController };

const DAY_MS = 86_400_000;

// Workflow runs (docs/spec/10-workflows.md): the engine that runs each step,
// appends what happens to the run's log and derives the run from it, so a
// run is the same after a restart; and the workflow files it runs.
export const createWorkflows = ({
	store,
	ports,
	appDir,
	appFiles,
	filesAt,
	record,
	changed,
	listChanged,
	historyDays,
	log,
	now = Date.now,
}: WorkflowsOptions) => {
	const runs = new Map<string, Entry>();
	const executing = new Map<string, Execution>();
	// What agents handed over through `workflow_output`, by run and step.
	const handed = new Map<string, Record<string, unknown>>();
	// The definitions the files held when last read, to tell a run whose
	// file has moved on.
	const latest = new Map<string, string>();
	const turns = createAgentTurns();
	const runners = createStepRunners(ports, turns);
	let tokens = 0;

	const projectOf = (id: string): Project => {
		const found = ports.projects().find((project) => project.id === id);
		if (found === undefined) throw new Error("The project is gone");
		return found;
	};
	const projectFolder = (project: Project): WorkflowFolder => ({
		scope: "project",
		project: project.id,
		dir: join(project.path, PROJECT_WORKFLOWS),
		files: filesAt(project.path),
	});
	const appFolder: WorkflowFolder = {
		scope: "app",
		project: null,
		dir: appDir,
		files: appFiles,
	};
	const key = (scope: WorkflowScope, project: string | null, id: string) =>
		`${scope}:${scope === "app" ? "" : project}:${id}`;

	const list = async (project?: string): Promise<WorkflowEntry[]> => {
		const projects =
			project === undefined ? [...ports.projects()] : [projectOf(project)];
		const read = await Promise.all(
			[...projects.map(projectFolder), appFolder].map(readWorkflows),
		);
		const all = read.flat();
		for (const entry of all) {
			if (entry.definition !== null && !entry.draft) {
				latest.set(
					key(entry.scope, entry.project, entry.id),
					JSON.stringify(entry.definition),
				);
			}
		}
		return all;
	};

	const worktreeOf = (id: string | null): WorkflowWorktree | null => {
		if (id === null) return null;
		for (const project of ports.projects()) {
			const found = project.worktrees.find((one) => one.id === id);
			if (found !== undefined) {
				return { id: found.id, path: found.path, branch: found.branch };
			}
		}
		return null;
	};

	const view = (entry: Entry) => {
		const known = latest.get(
			key(entry.meta.scope, entry.meta.project, entry.meta.workflow),
		);
		return runView(
			entry.meta,
			entry.core,
			known !== undefined && known !== JSON.stringify(entry.meta.definition),
		);
	};

	const contextOf = (entry: Entry) => (core: RunCore) => ({
		inputs: core.values,
		steps: core.outputs,
		worktree: worktreeOf(core.worktree),
		run: { id: entry.meta.id, workflow: entry.meta.definition.name },
		trigger: { kind: "manual" },
	});

	const syncWorktree = (entry: Entry) => {
		const worktree = entry.core.worktree;
		if (worktree === null) return;
		const next = worktreeRunState(view(entry));
		const text = JSON.stringify(next);
		if (text === entry.worktreeState) return;
		entry.worktreeState = text;
		record({
			type: "workflow.run.state",
			worktree,
			run: entry.meta.id,
			state: next?.state ?? null,
			reason: next?.reason ?? "",
			label: next?.label ?? "",
		});
	};

	const append = (entry: Entry, ...events: RunEvent[]) => {
		for (const event of events) {
			const at = now();
			store.append(entry.meta.id, entry.events.length, at, event);
			entry.events.push({ at, event });
			entry.core = reduceRun(entry.meta.definition, entry.core, { at, event });
			if (event.type === "run.succeeded" || event.type === "run.cancelled") {
				store.ended(entry.meta.id, at);
			}
		}
		syncWorktree(entry);
		changed(view(entry));
	};

	const found = (id: string) => {
		const entry = runs.get(id);
		if (entry === undefined) throw new Error("This run is gone");
		return entry;
	};

	const stop = (entry: Entry) => {
		executing.get(entry.meta.id)?.abort.abort();
		executing.delete(entry.meta.id);
		const worktree = entry.core.worktree;
		if (worktree !== null) turns.drop(worktree);
		for (const chat of Object.values(entry.core.chats))
			ports.agents.cancel(chat);
		const review = worktree === null ? null : ports.reviews.get(worktree);
		if (review !== null && review.active !== null)
			ports.agents.cancel(review.chat);
	};

	const succeed = (
		entry: Entry,
		step: string,
		output: Record<string, unknown>,
		port: string,
		marked = false,
	) => {
		append(entry, {
			type: "step.succeeded",
			step,
			output,
			port,
			...(marked ? { marked } : {}),
		});
		append(
			entry,
			...advance(
				entry.meta.definition,
				entry.core,
				contextOf(entry),
				{ step, port },
				now(),
			),
		);
		execute(entry);
	};

	const agentsOf = (core: RunCore, definition: WorkflowDefinition) => {
		const agents: Record<string, AgentChoice> = {};
		for (const [name, input] of Object.entries(definition.inputs)) {
			const value = core.values[name];
			const choice = agentChoice.safeParse(value);
			if (input.type === "agent" && choice.success) agents[name] = choice.data;
		}
		return agents;
	};

	const existing = (entry: Entry, project: Project) => (input: string) => {
		const value = entry.core.values[input];
		if (typeof value !== "object" || value === null || !("kind" in value)) {
			return undefined;
		}
		const found = project.worktrees.find((one) => {
			if (one.archived || one.index === 0) return false;
			if (value.kind === "issue" && "key" in value)
				return one.issue?.key === value.key;
			if (value.kind === "change" && "branch" in value)
				return one.branch === value.branch;
			if (value.kind === "worktree" && "id" in value)
				return one.id === value.id;
			return false;
		});
		return found === undefined
			? undefined
			: { id: found.id, path: found.path, branch: found.branch };
	};

	const runStep = (
		entry: Entry,
		id: string,
		step: WorkflowStep,
		answer: Record<string, string> | undefined,
	) => {
		const runId = entry.meta.id;
		tokens += 1;
		const execution = { token: tokens, abort: new AbortController() };
		executing.set(runId, execution);
		const current = () => executing.get(runId)?.token === execution.token;
		let buffer = "";
		let flush: ReturnType<typeof setTimeout> | undefined;
		const flushLog = () => {
			flush = undefined;
			if (buffer === "" || !current()) return;
			const text = buffer;
			buffer = "";
			append(entry, { type: "step.log", step: id, text });
		};
		const project = projectOf(entry.meta.project);
		const result: Promise<StepResult> = runners.run(step, {
			run: runId,
			id,
			project,
			worktree: worktreeOf(entry.core.worktree),
			context: contextOf(entry)(entry.core),
			agents: agentsOf(entry.core, entry.meta.definition),
			chats: entry.core.chats,
			answer,
			signal: execution.abort.signal,
			log(text) {
				buffer += text;
				flush ??= setTimeout(flushLog, 1000);
			},
			waiting(reason) {
				if (current())
					append(entry, { type: "step.waiting", step: id, reason });
			},
			setWorktree(worktree) {
				const busy = [...runs.values()].some(
					(other) =>
						other !== entry &&
						other.core.worktree === worktree.id &&
						isActive(other.core.state),
				);
				if (busy)
					throw new Error(`${worktree.branch} already has a run going on`);
				if (entry.core.worktree !== worktree.id) {
					append(entry, { type: "run.worktree", worktree: worktree.id });
				}
			},
			setChat(agent, chat) {
				append(entry, { type: "run.chat", agent, chat });
			},
			takeOutput() {
				const value = handed.get(`${runId}/${id}`);
				handed.delete(`${runId}/${id}`);
				return value;
			},
			existing: existing(entry, project),
			input: (name) => entry.core.values[name],
		});
		result
			.then((done) => {
				clearTimeout(flush);
				flushLog();
				if (!current()) return;
				executing.delete(runId);
				if ("wait" in done) {
					append(entry, {
						type: "step.waiting",
						step: id,
						reason: "ask",
						ask: done.ask,
					});
					return;
				}
				succeed(
					entry,
					id,
					done.output,
					done.port ?? STEP_PORTS[step.type][0] ?? "next",
				);
			})
			.catch((error: unknown) => {
				clearTimeout(flush);
				flushLog();
				if (!current()) return;
				executing.delete(runId);
				log
					.forWorktree(entry.core.worktree ?? "")
					.warn(`workflow step ${id} failed`, errorData(error));
				append(entry, {
					type: "step.failed",
					step: id,
					reason: errorMessage(error),
				});
			});
	};

	// Runs the step the run is at, if it is to run.
	const execute = (entry: Entry, answer?: Record<string, string>) => {
		const { core, meta } = entry;
		const id = core.current;
		if (id === null || executing.has(meta.id)) return;
		const checks =
			core.state === "waiting" && core.waiting?.reason === "checks";
		if (core.state !== "running" && !checks) return;
		const step = meta.definition.steps[id];
		if (step === undefined) {
			append(entry, {
				type: "step.failed",
				step: id,
				reason: "The step is not in the workflow",
			});
			return;
		}
		if (step.type === "if") {
			const port = holds(step.with.condition, contextOf(entry)(core))
				? "true"
				: "false";
			succeed(entry, id, { result: port === "true" }, port);
			return;
		}
		if (step.type === "repeat") {
			append(
				entry,
				core.pauseRequested
					? { type: "step.waiting", step: step.with.body, reason: "paused" }
					: { type: "step.started", step: step.with.body },
			);
			execute(entry);
			return;
		}
		runStep(entry, id, step, answer);
	};

	const valuesOf = async (
		project: Project,
		definition: WorkflowDefinition,
		inputs: Record<string, InputValue>,
	) => {
		const values: Record<string, unknown> = {};
		for (const [name, input] of Object.entries(definition.inputs)) {
			const given = inputs[name];
			switch (input.type) {
				case "issue": {
					if (given?.kind !== "issue")
						throw new Error(`Pick an issue for ${input.title}`);
					const detail = await ports.sourceControl
						.issue(project.id, given.key)
						.catch(() => ({
							title: given.title,
							description: "",
							url: given.url,
						}));
					values[name] = { ...given, description: detail.description };
					break;
				}
				case "change": {
					if (given?.kind !== "change")
						throw new Error(`Pick a change request for ${input.title}`);
					const request = await ports.sourceControl.request(project.id, {
						number: given.number,
					});
					if (request === null)
						throw new Error(`There is no change request ${given.number}`);
					values[name] = {
						kind: "change",
						number: request.number,
						title: request.title,
						url: request.url,
						branch: request.sourceBranch,
						description: request.description,
					};
					break;
				}
				case "worktree": {
					if (given?.kind !== "worktree")
						throw new Error(`Pick a worktree for ${input.title}`);
					const tree = project.worktrees.find(({ id }) => id === given.id);
					if (tree === undefined) throw new Error("The worktree is gone");
					values[name] = {
						kind: "worktree",
						id: tree.id,
						path: tree.path,
						branch: tree.branch,
					};
					break;
				}
				case "project":
					values[name] = {
						kind: "project",
						id: project.id,
						name: project.name,
						path: project.path,
					};
					break;
				case "agent":
					values[name] = given?.kind === "agent" ? given.agent : input.default;
					break;
				case "text": {
					const text = given?.kind === "text" ? given.text : input.default;
					if (text === undefined) throw new Error(`Fill in ${input.title}`);
					values[name] = text;
					break;
				}
				case "choice": {
					const text = given?.kind === "text" ? given.text : input.default;
					if (text === undefined || !input.options.includes(text)) {
						throw new Error(
							`Pick one of ${input.options.join(", ")} for ${input.title}`,
						);
					}
					values[name] = text;
					break;
				}
			}
		}
		return values;
	};

	const activeOn = (worktree: string) =>
		[...runs.values()].find(
			(entry) => entry.core.worktree === worktree && isActive(entry.core.state),
		);

	const add = (meta: RunMeta, events: LoggedRunEvent[]): Entry => {
		const entry: Entry = {
			meta,
			events,
			core: replayRun(meta.definition, events),
			worktreeState: "",
		};
		runs.set(meta.id, entry);
		return entry;
	};

	// Reads the runs as core starts. Those found cut off: a step that ran is
	// Interrupted and waits for the user; waits for checks and flow steps go
	// on.
	const recover = () => {
		store.prune(now() - historyDays() * DAY_MS);
		for (const stored of store.all()) {
			const entry = add(
				{
					id: stored.id,
					project: stored.project,
					workflow: stored.workflow,
					scope: stored.scope,
					definition: stored.definition,
				},
				stored.events,
			);
			const { core } = entry;
			if (core.worktree !== null) {
				entry.worktreeState = JSON.stringify(worktreeRunState(view(entry)));
			}
			const step =
				core.current === null
					? undefined
					: entry.meta.definition.steps[core.current];
			const checks =
				core.state === "waiting" && core.waiting?.reason === "checks";
			if (core.current === null || step === undefined) continue;
			if (
				checks ||
				(core.state === "running" &&
					(step.type === "if" || step.type === "repeat"))
			) {
				execute(entry);
			} else if (core.state === "running") {
				append(entry, {
					type: "step.waiting",
					step: core.current,
					reason: "interrupted",
				});
			}
		}
	};

	const answer = (
		id: string,
		step: string,
		values: Record<string, string>,
		approved: boolean | undefined,
		note: string | undefined,
	) => {
		const entry = found(id);
		const { core, meta } = entry;
		if (core.waiting?.reason !== "ask" || core.waiting.step !== step) {
			throw new Error("This step no longer waits for an answer");
		}
		const definition = meta.definition.steps[step];
		append(entry, { type: "step.answered", step, values });
		if (definition?.type === "approve") {
			if (approved === true) {
				succeed(
					entry,
					step,
					{ approved: true, note: "", ...values },
					"approved",
				);
				return;
			}
			const text = note?.trim() ?? "";
			if (text === "") {
				append(entry, { type: "run.cancelled", reason: "Rejected" });
				return;
			}
			succeed(
				entry,
				step,
				{ approved: false, note: text, ...values },
				"rejected",
			);
			return;
		}
		if (definition?.type === "ask") {
			succeed(entry, step, { ...values }, "next");
			return;
		}
		// A step that asked something of its own goes on with the answer.
		execute(entry, values);
	};

	const act = (id: string, action: RunAction, from: string | undefined) => {
		const entry = found(id);
		const { core, meta } = entry;
		const current = core.current;
		const open = isActive(core.state);
		if (!open) throw new Error("The run has ended");
		switch (action) {
			case "pause":
			case "unpause":
				append(entry, { type: "run.pauseRequested", on: action === "pause" });
				return;
			case "takeOver":
				if (current === null) return;
				stop(entry);
				append(entry, {
					type: "step.waiting",
					step: current,
					reason: "takenOver",
				});
				return;
			case "resume": {
				const step = from ?? current;
				if (step === null || meta.definition.steps[step] === undefined) {
					throw new Error("Pick a step to go on at");
				}
				stop(entry);
				append(entry, { type: "step.started", step });
				execute(entry);
				return;
			}
			case "retry": {
				if (current === null) return;
				stop(entry);
				const step = meta.definition.steps[current];
				const loop = core.loops.at(-1);
				if (step?.type === "repeat" && loop?.step === current) {
					append(
						entry,
						{ type: "loop.round", step: current, round: loop.round + 1 },
						{ type: "step.started", step: step.with.body },
					);
				} else {
					append(entry, { type: "step.started", step: current });
				}
				execute(entry);
				return;
			}
			case "markDone": {
				if (current === null) return;
				stop(entry);
				const step = meta.definition.steps[current];
				const port =
					step === undefined ? "next" : (STEP_PORTS[step.type][0] ?? "next");
				succeed(entry, current, {}, port, true);
				return;
			}
			case "cancel":
				stop(entry);
				append(entry, { type: "run.cancelled", reason: "Cancelled" });
				return;
		}
	};

	return {
		recover,
		list,
		templates: () =>
			TEMPLATES.map(({ id, name, description }) => ({
				id,
				name,
				description: description ?? "",
			})),
		async addTemplate(template: string, scope: WorkflowScope, project: string) {
			const chosen = TEMPLATES.find(({ id }) => id === template);
			if (chosen === undefined) throw new Error("There is no such template");
			const folder =
				scope === "project" ? projectFolder(projectOf(project)) : appFolder;
			const file = await writeWorkflow(folder, chosen.id, chosen, false).catch(
				(error: unknown) => {
					throw new Error(
						/EEXIST|exists/i.test(errorMessage(error))
							? `${chosen.id}.json is there already`
							: errorMessage(error),
					);
				},
			);
			listChanged();
			return file;
		},
		// Saves an agent's workflow as a draft in the project.
		async draft(project: string, id: string, data: unknown) {
			const file = await writeWorkflow(
				projectFolder(projectOf(project)),
				id,
				data,
				true,
			);
			listChanged();
			return file;
		},
		async keepDraft(project: string, id: string) {
			await keepDraft(projectFolder(projectOf(project)), id);
			listChanged();
		},
		runs: (project?: string) =>
			[...runs.values()]
				.filter(
					(entry) => project === undefined || entry.meta.project === project,
				)
				.map(view)
				.sort((a, b) => b.startedAt - a.startedAt),
		run: (id: string) => view(found(id)),
		async start(params: {
			project: string;
			scope: WorkflowScope;
			workflow: string;
			inputs: Record<string, InputValue>;
		}) {
			const project = projectOf(params.project);
			const entry = (await list(project.id)).find(
				(one) =>
					one.id === params.workflow &&
					one.scope === params.scope &&
					!(one.scope === "project" && one.project !== project.id),
			);
			if (entry === undefined) throw new Error("There is no such workflow");
			if (entry.definition === null || entry.errors.length > 0) {
				throw new Error(
					`${entry.name} has problems: ${entry.errors.map(({ message }) => message).join("; ")}`,
				);
			}
			const definition = entry.definition;
			const values = await valuesOf(project, definition, params.inputs);
			const worktreeInput = Object.values(values).find(
				(value): value is { kind: "worktree"; id: string } =>
					typeof value === "object" &&
					value !== null &&
					"kind" in value &&
					value.kind === "worktree",
			);
			if (
				worktreeInput !== undefined &&
				activeOn(worktreeInput.id) !== undefined
			) {
				throw new Error("That worktree already has a run going on");
			}
			const id = randomUUID();
			const meta: RunMeta = {
				id,
				project: project.id,
				workflow: definition.id,
				scope: params.scope,
				definition,
			};
			store.create(
				{
					id,
					project: project.id,
					workflow: definition.id,
					scope: params.scope,
					definition,
				},
				now(),
			);
			const run = add(meta, []);
			append(run, {
				type: "run.started",
				inputs: params.inputs,
				values,
				trigger: { kind: "manual" },
			});
			if (worktreeInput !== undefined) {
				append(run, { type: "run.worktree", worktree: worktreeInput.id });
			}
			append(run, { type: "step.started", step: definition.start });
			execute(run);
			return id;
		},
		answer,
		act,
		sessionEvent: turns.event,
		// What an agent hands over through `workflow_output`: checked against
		// the fields the step it runs for declared.
		output(chat: string, data: Record<string, unknown>): string {
			const entry = [...runs.values()].find(
				(one) =>
					isActive(one.core.state) &&
					Object.values(one.core.chats).includes(chat) &&
					one.core.current !== null,
			);
			const step = entry?.core.current;
			const definition =
				entry === undefined || step === null || step === undefined
					? undefined
					: entry.meta.definition.steps[step];
			if (
				entry === undefined ||
				step === null ||
				step === undefined ||
				definition?.type !== "agent.prompt" ||
				definition.with.output === undefined
			) {
				throw new Error("No workflow step of this chat waits for an output");
			}
			const problems = Object.entries(definition.with.output).flatMap(
				([name, field]) => {
					const value = data[name];
					if (value === undefined)
						return field.optional === true ? [] : [`${name} is missing`];
					const ok =
						field.type === "list"
							? Array.isArray(value) &&
								value.every((one) => typeof one === "string")
							: typeof value === field.type;
					if (!ok)
						return [
							`${name} must be ${field.type === "list" ? "a list of texts" : `a ${field.type}`}`,
						];
					if (field.enum !== undefined && !field.enum.includes(String(value))) {
						return [`${name} must be one of ${field.enum.join(", ")}`];
					}
					return [];
				},
			);
			if (problems.length > 0) throw new Error(problems.join("; "));
			handed.set(`${entry.meta.id}/${step}`, data);
			return `Saved the output of ${definition.title ?? step}.`;
		},
		// For when core exits: steps under way end with it.
		shutdown() {
			for (const execution of executing.values()) execution.abort.abort();
			executing.clear();
		},
	};
};

export type Workflows = ReturnType<typeof createWorkflows>;
