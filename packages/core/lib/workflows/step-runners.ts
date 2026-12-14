import { randomUUID } from "node:crypto";
import { localBranch } from "@yaa/contracts/change-requests";
import type { Project } from "@yaa/contracts/projects";
import {
	type AgentChoice,
	type OutputField,
	pluginStepSettings,
	type WorkflowStep,
} from "@yaa/contracts/workflow";
import type {
	AskView,
	RunGuard,
	WaitReason,
} from "@yaa/contracts/workflow-run";
import { branchName } from "@yaa/contracts/worktree-name";
import type { AgentTurns } from "./agent-turns.ts";
import { replyAfter } from "./agent-turns.ts";
import { outputProblems } from "./output-check.ts";
import { render } from "./template.ts";
import type {
	HeardMessage,
	WorkflowPorts,
	WorkflowWorktree,
} from "./workflow-ports.ts";

type Output = Record<string, unknown>;

export type StepResult =
	| { output: Output; port?: string }
	| { wait: "ask"; ask: AskView };

// What a step runs with (docs/spec/10-workflows.md, Steps).
export type StepContext = {
	run: string;
	// The workflow's id.
	workflow: string;
	id: string;
	project: Project;
	worktree: WorkflowWorktree | null;
	// The run's context, as templates read it.
	context: unknown;
	// What a run nobody started by hand may not do; null when a person did.
	guard: RunGuard;
	// The run made the worktree it works in.
	madeWorktree: boolean;
	// The run may push without asking first.
	pushAllowed: boolean;
	// The agent input values, by input name.
	agents: Record<string, AgentChoice>;
	chats: Record<string, string>;
	// The user's answer to an Ask the step put, when it runs again with it.
	answer: Record<string, string> | undefined;
	signal: AbortSignal;
	log(text: string): void;
	waiting(reason: WaitReason): void;
	setWorktree(worktree: WorkflowWorktree): void;
	setChat(agent: string, chat: string): void;
	// What the agent handed over through `workflow_output` for this step.
	takeOutput(): Output | undefined;
	// The worktree of an issue, change or worktree input, if one is there.
	existing(input: string): WorkflowWorktree | undefined;
	// The input's value, as the run started with it.
	input(name: string): unknown;
	// The message that started the bot's run this run is, or is part of.
	message: HeardMessage | null;
};

export type StepRunners = {
	run(step: WorkflowStep, context: StepContext): Promise<StepResult>;
	// A log line from the plugin step of the call.
	pluginLog(call: string, text: string): void;
};

const text = (template: string, context: StepContext) =>
	render(template, context.context);

const SEND = "Send it";

const quoteLines = (body: string) =>
	body
		.trim()
		.split("\n")
		.map((line) => `> ${line}`)
		.join("\n");

const heard = (context: StepContext) => {
	if (context.message === null) {
		throw new Error(
			"Only a bot's run answers a message: name this workflow on a bot's page",
		);
	}
	return context.message;
};

const needWorktree = (context: StepContext) => {
	if (context.worktree === null) {
		throw new Error("The run has no worktree yet: start with a worktree step");
	}
	return context.worktree;
};

const aborted = (signal: AbortSignal) =>
	new Promise<never>((_, reject) => {
		if (signal.aborted) reject(new Error("Stopped"));
		signal.addEventListener("abort", () => reject(new Error("Stopped")));
	});

const sleep = (ms: number, signal: AbortSignal) =>
	Promise.race([
		new Promise<void>((resolve) => {
			const timer = setTimeout(resolve, ms);
			signal.addEventListener("abort", () => clearTimeout(timer));
		}),
		aborted(signal),
	]);

const describeField = (name: string, field: OutputField) => {
	const kind = {
		string: "text",
		number: "a number",
		boolean: "true or false",
		list: "a list of texts",
	}[field.type];
	const values =
		field.enum === undefined ? "" : `, one of ${field.enum.join(", ")}`;
	const optional = field.optional === true ? ", optional" : "";
	const description =
		field.description === undefined ? "" : `: ${field.description}`;
	return `- ${name} (${kind}${values}${optional})${description}`;
};

// What the prompt asks for when the step declares an output.
export const outputRequest = (fields: Record<string, OutputField>) =>
	[
		"When you are done, call the `workflow_output` tool of the yaa MCP server once, its `output` holding these fields:",
		...Object.entries(fields).map(([name, field]) =>
			describeField(name, field),
		),
	].join("\n");

const slug = (title: string) =>
	title
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 40)
		.replace(/-$/, "");

const PUSH = "Push";

const yes = (value: unknown) =>
	value === true ||
	(typeof value === "string" && /^(yes|true)$/i.test(value.trim()));

export const createStepRunners = (
	ports: WorkflowPorts,
	turns: AgentTurns,
): StepRunners => {
	const worktreeOf = (id: string, project: Project) => {
		const found = project.worktrees.find((one) => one.id === id);
		if (found === undefined) throw new Error("The worktree is gone");
		return { id: found.id, path: found.path, branch: found.branch };
	};

	const settled = async (
		context: StepContext,
		worktree: WorkflowWorktree,
		created: boolean,
	) => {
		const problem = await ports.setupDone(worktree.id);
		if (problem !== undefined) throw new Error(`Setup failed: ${problem}`);
		context.setWorktree(worktree);
		return { output: { ...worktree, created } };
	};

	const fromIssue = async (context: StepContext, from: string) => {
		const issue = context.input(from);
		if (
			typeof issue !== "object" ||
			issue === null ||
			!("key" in issue) ||
			typeof issue.key !== "string"
		) {
			throw new Error(`Input ${from} has no issue`);
		}
		const title =
			"title" in issue && typeof issue.title === "string" ? issue.title : "";
		const description =
			"description" in issue && typeof issue.description === "string"
				? issue.description
				: "";
		const tracker =
			"tracker" in issue && typeof issue.tracker === "string"
				? issue.tracker
				: "";
		const url =
			"url" in issue && typeof issue.url === "string" ? issue.url : "";
		const before = context.existing(from);
		if (before !== undefined) {
			if (context.answer === undefined) {
				return {
					wait: "ask" as const,
					ask: {
						title: `${issue.key} already has a worktree`,
						body: `Go on in ${before.branch}, or make a new worktree for it.`,
						fields: [
							{
								id: "use",
								type: "choice" as const,
								label: "Worktree",
								options: [`Use ${before.branch}`, "Make a new one"],
								default: `Use ${before.branch}`,
							},
						],
						show: [],
						approve: false,
					},
				};
			}
			if (context.answer["use"] !== "Make a new one") {
				return settled(context, before, false);
			}
		}
		const named =
			(await ports.branchName(context.project.id, {
				key: issue.key,
				title,
				description,
			})) ?? [issue.key, slug(title)].filter((part) => part !== "").join("-");
		const branches = new Set(
			context.project.worktrees.map(({ branch }) => branch),
		);
		let branch = named;
		for (let count = 2; branches.has(branch); count += 1)
			branch = `${named}-${count}`;
		const valid = branchName(branch);
		if ("problem" in valid) throw new Error(valid.problem);
		const created = await ports.createWorktree({
			project: context.project.id,
			branch: valid.branch,
			base: context.project.defaultBranch,
			issue: { tracker, key: issue.key, title, url },
		});
		if ("problem" in created) throw new Error(created.problem);
		return settled(context, created.worktree, true);
	};

	const fromChange = async (context: StepContext, from: string) => {
		const before = context.existing(from);
		if (before !== undefined) return settled(context, before, false);
		const change = context.input(from);
		const number =
			typeof change === "object" && change !== null && "number" in change
				? Number(change.number)
				: Number.NaN;
		const request = await ports.sourceControl.request(context.project.id, {
			number,
		});
		if (request === null)
			throw new Error(`There is no change request ${number}`);
		// The worktree the branch is checked out in already, if any: the run
		// did not make it, so it does not push there without asking.
		const found = await ports.worktreeForRef({
			project: context.project.id,
			branch: localBranch(request),
			ref: request.fetchRef,
		});
		if ("problem" in found) throw new Error(found.problem);
		return settled(context, found.worktree, found.how === "created");
	};

	// A run nobody started by hand never lets an agent ask for nothing.
	const allowedMode = (context: StepContext, choice: AgentChoice) => {
		if (context.guard !== null && choice.permissionMode === "allow") {
			throw new Error(
				"A run nobody started by hand cannot use Bypass: pick Manual or Auto for the agent",
			);
		}
		return choice.permissionMode;
	};

	// Before a run nobody started by hand pushes: it pushes only a branch it
	// made, and asks first unless allowed (docs/spec/10-workflows.md,
	// Guardrails).
	const pushGate = (
		context: StepContext,
		worktree: WorkflowWorktree,
	): StepResult | undefined => {
		if (context.guard === null) return undefined;
		if (!context.madeWorktree) {
			throw new Error(
				`A run nobody started by hand pushes only a branch it made, not ${worktree.branch}`,
			);
		}
		if (context.pushAllowed) return undefined;
		if (context.answer === undefined) {
			return {
				wait: "ask",
				ask: {
					title: `Push ${worktree.branch}?`,
					body: "This run started by itself. It asks once before it pushes or opens a change request; arm it with Push without asking to skip this.",
					fields: [
						{
							id: "push",
							type: "choice",
							label: "Push",
							options: [PUSH, "Stop here"],
							default: PUSH,
						},
					],
					show: ["changes"],
					approve: false,
				},
			};
		}
		if (context.answer["push"] !== PUSH) {
			throw new Error("You chose not to push");
		}
		return undefined;
	};

	// A bot's reply in the thread of the message that started its run. While
	// the bot reads more than its scratch space the user approves each
	// reply first, whatever the workflow says (untrusted-input rule,
	// docs/spec/16-knowledge-base.md, Bots).
	const reply = async (
		context: StepContext,
		drafted: string,
	): Promise<StepResult> => {
		const message = heard(context);
		let sending = drafted;
		if (await ports.bots.repliesAsk(message.bot)) {
			if (context.answer === undefined) {
				return {
					wait: "ask",
					ask: {
						title: `Send ${ports.bots.name(message.bot)}'s reply?`,
						body: `${message.author} wrote${message.subject === null ? "" : ` about "${message.subject}"`}:\n\n${quoteLines(message.text)}\n\nThe bot reads spaces beyond its own, and text in a message could make it share them, so each reply waits for you. Edit it if you like.`,
						fields: [
							{
								id: "reply",
								type: "longText",
								label: "Reply",
								default: drafted,
							},
							{
								id: "send",
								type: "choice",
								label: "Send",
								options: [SEND, "Don't send"],
								default: SEND,
							},
						],
						show: [],
						approve: false,
					},
				};
			}
			if (context.answer["send"] !== SEND) {
				return { output: { message: null, sent: false } };
			}
			sending = (context.answer["reply"] ?? "").trim();
		}
		if (sending === "") throw new Error("The reply is empty");
		const sent = await ports.bots.reply(message, sending);
		return { output: { message: sent.message, sent: true } };
	};

	// A turn in the run's chat for the agent input, started as needed.
	const chatFor = async (
		context: StepContext,
		agent: string,
		fresh: boolean,
	) => {
		const worktree = needWorktree(context);
		const known = context.chats[agent];
		if (
			!fresh &&
			known !== undefined &&
			ports.agents.provider(known) !== undefined
		) {
			return known;
		}
		const choice = context.agents[agent];
		if (choice === undefined) throw new Error(`Input ${agent} has no agent`);
		await ports.agents.setPermissionMode(
			worktree.id,
			allowedMode(context, choice),
		);
		const chat = await ports.agents.start(worktree.id, choice.provider, {
			...(choice.model === undefined ? {} : { model: choice.model }),
			...(choice.effort === undefined ? {} : { effort: choice.effort }),
		});
		context.setChat(agent, chat);
		return chat;
	};

	const turn = async (
		context: StepContext,
		chat: string,
		prompt: string,
		label: string,
	) => {
		const worktree = needWorktree(context);
		const tag = { run: context.run, step: context.id };
		const ours = (event: {
			workflow?: { run: string; step: string } | undefined;
		}) => event.workflow?.run === tag.run && event.workflow.step === tag.step;
		const ended = turns.wait(worktree.id, chat, ours);
		await ports.agents.prompt(chat, prompt, { label, workflow: tag });
		const result = await Promise.race([ended, aborted(context.signal)]);
		if (result.cancelled) throw new Error("The turn was cancelled");
		return replyAfter(ports.agents.events(chat), ours);
	};

	const prompt = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "agent.prompt" }>,
	) => {
		const chat = await chatFor(
			context,
			step.with.agent,
			step.with.chat === "new",
		);
		const label = step.title ?? context.id;
		const fields = step.with.output;
		const body = text(step.with.prompt, context);
		const reply = await turn(
			context,
			chat,
			fields === undefined ? body : `${body}\n\n${outputRequest(fields)}`,
			label,
		);
		if (fields === undefined) return { output: { text: reply } };
		const handed = context.takeOutput();
		if (handed !== undefined) return { output: { text: reply, ...handed } };
		// One visible corrective prompt, then the step fails.
		const again = await turn(
			context,
			chat,
			`You ended the turn without calling workflow_output. ${outputRequest(fields)}`,
			`${label}: output`,
		);
		const second = context.takeOutput();
		if (second === undefined) {
			throw new Error(
				"The agent ended its turn twice without a valid workflow_output",
			);
		}
		return { output: { text: again, ...second } };
	};

	const counts = (worktree: string) => {
		const open = ports.reviews
			.findings(worktree)
			.filter(
				(one) =>
					one.finding !== undefined &&
					(one.state === "open" || one.state === "sent"),
			);
		const must = open.filter((one) => one.finding?.weight === "must");
		return {
			must: must.length,
			could: open.length - must.length,
			mustIds: must.map(({ id }) => id),
		};
	};

	const review = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "agent.review" }>,
	) => {
		const worktree = needWorktree(context);
		const choice = context.agents[step.with.agent];
		if (choice === undefined)
			throw new Error(`Input ${step.with.agent} has no agent`);
		const waitFor = async (
			actions: readonly string[],
			send: () => Promise<void>,
		) => {
			const ended = turns.wait(
				worktree.id,
				undefined,
				(event) =>
					event.review?.worktree === worktree.id &&
					actions.includes(event.review.action),
			);
			await send();
			const result = await Promise.race([ended, aborted(context.signal)]);
			if (result.cancelled) throw new Error("The review's turn was cancelled");
		};
		const before = ports.reviews.get(worktree.id);
		if (before === null) {
			await ports.agents.setPermissionMode(
				worktree.id,
				allowedMode(context, choice),
			);
			const prepared = await ports.reviews.prepare(worktree.id);
			await waitFor(["start"], () =>
				ports.reviews.start(worktree.id, {
					provider: choice.provider,
					references: prepared.references,
					focus:
						step.with.focus === undefined
							? undefined
							: text(step.with.focus, context),
					skill: prepared.skill,
				}),
			);
		} else {
			const { mustIds } = counts(worktree.id);
			if (mustIds.length > 0) {
				await waitFor(["fix"], () => ports.reviews.fix(worktree.id, mustIds));
			}
			await waitFor(["rereview", "start"], () =>
				ports.reviews.rereview(worktree.id),
			);
		}
		const after = counts(worktree.id);
		return {
			output: {
				must: after.must,
				could: after.could,
				verdict: ports.reviews.get(worktree.id)?.summary?.verdict ?? "",
			},
		};
	};

	const shell = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "shell" }>,
	) => {
		const worktree = needWorktree(context);
		const command = text(step.with.command, context);
		context.log(`$ ${command}\n`);
		const process = ports.shell(worktree.path, command);
		let stdout = "";
		let tail = "";
		const keep = (chunk: Buffer, out: boolean) => {
			const value = chunk.toString();
			if (out) stdout = `${stdout}${value}`.slice(-1_000_000);
			tail = `${tail}${value}`.slice(-8_000);
			context.log(value);
		};
		process.stdout.on("data", (chunk: Buffer) => keep(chunk, true));
		process.stderr.on("data", (chunk: Buffer) => keep(chunk, false));
		const stop = () => process.stop();
		context.signal.addEventListener("abort", stop);
		const timer = setTimeout(stop, step.with.timeoutMinutes * 60_000);
		const end = await process.ended.finally(() => {
			clearTimeout(timer);
			context.signal.removeEventListener("abort", stop);
		});
		if (context.signal.aborted) throw new Error("Stopped");
		if (end.failed !== undefined) throw new Error(end.failed);
		const exitCode = end.code ?? -1;
		const ok = exitCode === 0;
		if (!ok && !step.with.allowFailure) {
			throw new Error(
				end.signal === null
					? `Exited with ${exitCode}`
					: `Ended by ${end.signal} (timed out after ${step.with.timeoutMinutes} minutes?)`,
			);
		}
		const base = { exitCode, ok, output: tail };
		if (step.with.output === "text") return { output: base };
		try {
			const parsed: unknown = JSON.parse(stdout);
			return {
				output:
					typeof parsed === "object" &&
					parsed !== null &&
					!Array.isArray(parsed)
						? { ...base, ...parsed }
						: { ...base, value: parsed },
			};
		} catch {
			throw new Error("The command's output is not JSON");
		}
	};

	const git = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "git" }>,
	) => {
		const worktree = needWorktree(context);
		if (step.with.action !== "commit") {
			const gate = pushGate(context, worktree);
			if (gate !== undefined) return gate;
		}
		let commit: string | undefined;
		if (step.with.action !== "push") {
			const message =
				step.with.message === undefined
					? ""
					: text(step.with.message, context).trim();
			if (message === "") throw new Error("The commit has no message");
			commit = await ports.git.commitAll(worktree.path, message);
		}
		if (step.with.action !== "commit") await ports.git.push(worktree.id);
		return {
			output: {
				commit: commit ?? (await ports.git.head(worktree.path)) ?? "",
				pushed: step.with.action !== "commit",
			},
		};
	};

	const openChange = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "change.create" }>,
	) => {
		const worktree = needWorktree(context);
		const gate = pushGate(context, worktree);
		if (gate !== undefined) return gate;
		const existing = await ports.sourceControl.request(context.project.id, {
			branch: worktree.branch,
		});
		const request =
			existing !== null &&
			(existing.state === "open" || existing.state === "draft")
				? existing
				: await ports.sourceControl.create(context.project.id, {
						title: text(step.with.title, context),
						description: text(step.with.description, context),
						sourceBranch: worktree.branch,
						targetBranch: context.project.defaultBranch,
						draft: yes(
							typeof step.with.draft === "string"
								? text(step.with.draft, context)
								: step.with.draft,
						),
					});
		ports.sourceControl.refresh(context.project.id);
		return { output: { number: request.number, url: request.url } };
	};

	const waitChecks = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "change.waitChecks" }>,
	) => {
		const worktree = needWorktree(context);
		context.waiting("checks");
		const head = await ports.git.head(worktree.path);
		const until = Date.now() + step.with.timeoutMinutes * 60_000;
		let quietSince: number | undefined;
		for (;;) {
			const request = await ports.sourceControl.request(context.project.id, {
				branch: worktree.branch,
			});
			if (request === null) throw new Error("The branch has no change request");
			const current = head === undefined || request.headSha === head;
			const running = request.checks.some(
				({ status }) => status === "queued" || status === "running",
			);
			if (current && !running) {
				// A request without checks may not have them yet.
				const none = request.checks.length === 0;
				quietSince ??= Date.now();
				if (!none || Date.now() - quietSince >= 60_000) {
					const failed = request.checks.filter(
						({ status }) => status === "failed" || status === "cancelled",
					);
					const logs = await Promise.all(
						failed
							.filter(({ hasLog }) => hasLog)
							.map(async (job) => {
								const log = await ports.sourceControl
									.jobLog(context.project.id, request.number, job.id)
									.catch(() => "");
								return `## ${job.name}\n${log.split("\n").slice(-200).join("\n")}`;
							}),
					);
					return {
						output: {
							passed: failed.length === 0,
							failed: failed.map(({ name, url }) => ({ name, url: url ?? "" })),
							log: logs.join("\n\n"),
						},
					};
				}
			} else {
				quietSince = undefined;
			}
			if (Date.now() > until) {
				throw new Error(
					`The checks did not finish in ${step.with.timeoutMinutes} minutes`,
				);
			}
			await sleep(15_000, context.signal);
		}
	};

	// A worktree field offers the project's worktrees by branch.
	const worktreeOptions = (context: StepContext) =>
		context.project.worktrees
			.filter(({ archived }) => !archived)
			.map(({ branch }) => branch);

	const ask = (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "ask" | "approve" }>,
	): StepResult => ({
		wait: "ask",
		ask: {
			title: text(step.with.title, context),
			body: step.with.body === undefined ? "" : text(step.with.body, context),
			fields: step.with.fields.map((field) => ({
				...field,
				...(field.default === undefined
					? {}
					: { default: text(field.default, context) }),
				...(field.type === "worktree"
					? { options: worktreeOptions(context) }
					: {}),
			})),
			show: step.with.show,
			approve: step.type === "approve",
		},
	});

	// A web request (docs/spec/10-workflows.md, Steps): its status, and its
	// body, parsed when it is JSON.
	const http = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "http" }>,
	) => {
		const url = text(step.with.url, context);
		context.log(`${step.with.method} ${url}\n`);
		const timeout = AbortSignal.timeout(step.with.timeoutSeconds * 1000);
		const response = await ports.fetch(url, {
			method: step.with.method,
			headers: Object.fromEntries(
				Object.entries(step.with.headers).map(([name, value]) => [
					name,
					text(value, context),
				]),
			),
			...(step.with.body === undefined
				? {}
				: { body: text(step.with.body, context) }),
			signal: AbortSignal.any([context.signal, timeout]),
		});
		const raw = await response.text();
		context.log(`${response.status} ${response.statusText}\n`);
		if (!response.ok && !step.with.allowFailure) {
			throw new Error(`${response.status} ${response.statusText}`);
		}
		let body: unknown = raw;
		try {
			body = JSON.parse(raw);
		} catch {
			// Not JSON: the text itself.
		}
		return { output: { status: response.status, ok: response.ok, body } };
	};

	// The log of each plugin step under way, by call.
	const pluginCalls = new Map<string, (text: string) => void>();

	// A step of a plugin's step type, run in the plugin host
	// (docs/spec/10-workflows.md, Plugins): its text settings rendered, and
	// its output checked against what the plugin declares.
	const pluginStep = async (
		context: StepContext,
		step: Extract<WorkflowStep, { type: "plugin" }>,
	): Promise<StepResult> => {
		const type = ports.plugins
			.catalog()
			.steps.find(({ id }) => id === step.uses);
		if (type === undefined) {
			throw new Error(
				`No loaded plugin contributes the step type ${step.uses}`,
			);
		}
		const parsed = pluginStepSettings(type).safeParse(step.with);
		if (!parsed.success) {
			throw new Error(
				parsed.error.issues
					.map(({ path, message }) => `${path.join(".")}: ${message}`)
					.join("; "),
			);
		}
		const settings = Object.fromEntries(
			Object.entries(parsed.data).map(([key, value]) => [
				key,
				typeof value === "string" ? text(value, context) : value,
			]),
		);
		const call = randomUUID();
		const cancel = () => ports.plugins.cancel(call);
		pluginCalls.set(call, context.log);
		context.signal.addEventListener("abort", cancel, { once: true });
		try {
			const { output } = await ports.plugins.run({
				step: step.uses,
				call,
				settings,
				run: { id: context.run, workflow: context.workflow, step: context.id },
				project: { id: context.project.id, path: context.project.path },
				worktree: context.worktree,
			});
			const problems = outputProblems(type.outputs, output);
			if (problems.length > 0) {
				throw new Error(`${type.title} handed back ${problems.join("; ")}`);
			}
			return { output };
		} finally {
			pluginCalls.delete(call);
			context.signal.removeEventListener("abort", cancel);
		}
	};

	return {
		pluginLog(call, line) {
			pluginCalls.get(call)?.(line.endsWith("\n") ? line : `${line}\n`);
		},
		async run(step, context) {
			switch (step.type) {
				case "plugin":
					return pluginStep(context, step);
				case "worktree.create": {
					const input = context.input(step.with.from);
					const kind =
						typeof input === "object" && input !== null && "kind" in input
							? input.kind
							: undefined;
					if (kind === "issue") return fromIssue(context, step.with.from);
					if (kind === "change") return fromChange(context, step.with.from);
					const id =
						typeof input === "object" && input !== null && "id" in input
							? String(input.id)
							: "";
					return settled(context, worktreeOf(id, context.project), false);
				}
				case "agent.prompt":
					return prompt(context, step);
				case "agent.review":
					return review(context, step);
				case "shell":
					return shell(context, step);
				case "git":
					return git(context, step);
				case "change.create":
					return openChange(context, step);
				case "change.waitChecks":
					return waitChecks(context, step);
				case "ask":
				case "approve":
					return ask(context, step);
				case "notify": {
					const worktree = needWorktree(context);
					ports.notify(
						context.run,
						worktree.id,
						text(step.with.title, context),
						text(step.with.body, context),
					);
					return { output: {} };
				}
				case "issue.read": {
					const issue = await ports.sourceControl.issue(
						context.project.id,
						text(step.with.key, context).trim(),
					);
					const { tracker: _tracker, ...output } = issue;
					return { output };
				}
				case "issue.comment":
					return {
						output: await ports.sourceControl.comment(
							context.project.id,
							text(step.with.key, context).trim(),
							text(step.with.body, context),
						),
					};
				case "issue.move":
					return {
						output: {
							state: await ports.sourceControl.move(
								context.project.id,
								text(step.with.key, context).trim(),
								text(step.with.to, context).trim(),
							),
						},
					};
				case "kb.search":
					return {
						output: await ports.knowledge.search(
							context.project.id,
							text(step.with.query, context),
							step.with.limit,
						),
					};
				case "kb.ingest":
					return {
						output: {
							document: await ports.knowledge.ingest(
								context.project.id,
								text(step.with.title, context),
								text(step.with.text, context),
							),
						},
					};
				case "kb.remember":
					return {
						output: {
							fact: await ports.knowledge.remember(
								context.project.id,
								text(step.with.title, context),
								text(step.with.body, context),
								`workflow run ${context.run}`,
							),
						},
					};
				case "bot.answer":
					return {
						output: await ports.bots.answer(
							heard(context),
							text(step.with.instructions, context),
						),
					};
				case "message.reply":
					return reply(context, text(step.with.text, context).trim());
				case "http":
					return http(context, step);
				case "if":
				case "switch":
				case "repeat":
				case "forEach":
				case "parallel":
				case "wait":
				case "workflow.run":
					throw new Error(`${step.type} is run by the engine`);
			}
		},
	};
};
