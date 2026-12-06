import { errorMessage } from "@yaa/contracts/errors";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type {
	CreateWorktreeResult,
	FinishAction,
	Project,
	Worktree,
} from "@yaa/contracts/projects";
import type { AgentReport } from "@yaa/contracts/providers";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import * as z from "zod";
import type { SessionInfo, StartConfig } from "../agents/agent-sessions.ts";
import { clean, resolveEffortOption } from "../agents/resolve-effort.ts";
import {
	type AvailableProvider,
	type CallerAgent,
	type DisconnectedProvider,
	mentionsProvider,
	type ResolvedTarget,
	resolveAgentTarget,
} from "../agents/resolve-target.ts";
import type { SetupStatus } from "../steps/worktree-steps.ts";
import { type ToolPart, text } from "./yaa-tools.ts";

export type WorktreeToolsOptions = {
	projectOf(worktree: string): { project: Project; worktree: Worktree };
	states(): Readonly<Record<string, WorktreeState>>;
	createWorktree(params: {
		project: string;
		branch: string;
		base: string;
	}): Promise<CreateWorktreeResult>;
	rollbackWorktree(
		id: string,
		action: FinishAction,
		force: boolean,
	): Promise<{ problem?: string }>;
	setupStatus(worktree: string): SetupStatus | undefined;
	sessionInfo(sessionId: string): SessionInfo | undefined;
	providers(): readonly PluginProvider[];
	inspect(provider: string): Promise<AgentReport>;
	startChat(
		worktree: string,
		provider: string,
		config?: StartConfig,
	): Promise<string>;
	promptChat(sessionId: string, text: string): Promise<void>;
	reportStartError(worktree: string, provider: string, message: string): void;
	isWorktreeInUse(worktree: string): boolean;
	log: Logger;
};

export type WorktreeToolsHandle = {
	tools: ToolPart;
	invalidateProviders(): void;
};

const INSTRUCTIONS =
	"Use worktree_create to start a new git worktree (and optionally start an agent chat on it) when asked to work in a new branch or worktree. If the user asks for a different agent, model, version, or thinking level, call worktree_agents first to inspect connected providers and models.";

const formatModelDisplay = (
	modelLabel: string | undefined,
	model: string | undefined,
): string | undefined => {
	if (modelLabel !== undefined && model !== undefined && modelLabel !== model) {
		return `${modelLabel} [${model}]`;
	}
	return modelLabel ?? model;
};

const formatStartedSummary = ({
	wt,
	chatId,
	provider,
	modelLabel,
	model,
	effort,
	status,
}: {
	wt: Worktree;
	chatId?: string | undefined;
	provider: string;
	modelLabel?: string | undefined;
	model?: string | undefined;
	effort?: string | undefined;
	status: "running" | "waiting_for_setup";
}): string => {
	const modelText = formatModelDisplay(modelLabel, model);
	const parts = [
		`Created worktree on branch ${wt.branch} at ${wt.path} (id: ${wt.id}).`,
		`Status: ${status}.`,
		`Provider: ${provider}`,
		...(modelText === undefined ? [] : [`Model: ${modelText}`]),
		...(effort === undefined ? [] : [`Effort: ${effort}`]),
		...(chatId === undefined ? [] : [`Chat: ${chatId}`]),
	];
	if (status === "waiting_for_setup") {
		parts.push(
			"Setup steps are running; the chat will start automatically once setup finishes.",
		);
	}
	return parts.join(" ");
};

const callerFrom = (info: SessionInfo | undefined): CallerAgent | undefined =>
	info === undefined
		? undefined
		: {
				provider: info.provider,
				...(info.model === undefined ? {} : { model: info.model }),
				...(info.modelLabel === undefined
					? {}
					: { modelLabel: info.modelLabel }),
				...(info.effort === undefined ? {} : { effort: info.effort }),
			};

type InspectResult =
	| { connected: true; entry: AvailableProvider }
	| { connected: false; provider: DisconnectedProvider };

// Tools on yaa's MCP server for inspecting worktrees/agents and spawning a
// new worktree with an initial chat turn (docs/decisions/0102-worktree-tools-over-mcp.md).
export const createWorktreeTools = ({
	projectOf,
	states,
	createWorktree,
	rollbackWorktree,
	setupStatus,
	sessionInfo,
	providers,
	inspect,
	startChat,
	promptChat,
	reportStartError,
	isWorktreeInUse,
	log,
}: WorktreeToolsOptions): WorktreeToolsHandle => {
	// Cache only connected providers so missing or signed-out agents re-check.
	const connectedCache = new Map<string, AvailableProvider>();
	const inFlight = new Map<string, Promise<InspectResult>>();
	let cacheGeneration = 0;
	// Chats spawned by `worktree_create`, guarded during their autonomous turn.
	const spawnedChats = new Set<string>();

	const resetCache = () => {
		cacheGeneration += 1;
		connectedCache.clear();
		inFlight.clear();
	};

	const inspectProvider = (
		provider: PluginProvider,
	): Promise<InspectResult> => {
		const cached = connectedCache.get(provider.id);
		if (cached !== undefined) {
			return Promise.resolve({ connected: true, entry: cached });
		}
		const active = inFlight.get(provider.id);
		if (active !== undefined) return active;
		const gen = cacheGeneration;
		const run = inspect(provider.id)
			.then((report): InspectResult => {
				if (report.state === "connected") {
					const entry: AvailableProvider = {
						id: provider.id,
						title: provider.title,
						models: report.models,
						...(report.model === undefined
							? {}
							: { defaultModel: report.model }),
					};
					if (gen === cacheGeneration) connectedCache.set(provider.id, entry);
					return { connected: true, entry };
				}
				const reason =
					report.state === "signed-out" ? report.how : report.problem;
				return {
					connected: false,
					provider: {
						id: provider.id,
						title: provider.title,
						state: report.state,
						reason,
					},
				};
			})
			.finally(() => {
				if (inFlight.get(provider.id) === run) inFlight.delete(provider.id);
			});
		inFlight.set(provider.id, run);
		return run;
	};

	const inspectAll = async () =>
		Promise.all(providers().map((provider) => inspectProvider(provider)));

	// Avoids spawning scratch sessions when the caller's own session already
	// tells us what we need.
	const resolveTarget = async (
		request: {
			provider?: string | undefined;
			model?: string | undefined;
			effort?: string | undefined;
		},
		callerInfo: SessionInfo | undefined,
	): Promise<ResolvedTarget> => {
		const caller = callerFrom(callerInfo);
		const reqProvider = clean(request.provider);
		const reqModel = clean(request.model);
		const reqEffort = clean(request.effort);

		if (
			reqProvider === undefined &&
			reqModel === undefined &&
			reqEffort === undefined
		) {
			return resolveAgentTarget({}, caller, []);
		}

		if (
			reqProvider === undefined &&
			reqModel === undefined &&
			reqEffort !== undefined
		) {
			return resolveAgentTarget({ effort: reqEffort }, caller, []);
		}

		const declared = providers();
		const otherDeclared = declared.filter(
			({ id }) => id !== callerInfo?.provider,
		);

		// Try the caller's own provider first when it already reported models,
		// unless the query names another loaded provider.
		if (callerInfo !== undefined && callerInfo.models.length > 0) {
			const callerDef = declared.find(({ id }) => id === callerInfo.provider);
			const callerProvider: AvailableProvider = {
				id: callerInfo.provider,
				title: callerDef?.title ?? callerInfo.provider,
				models: callerInfo.models,
				...(callerInfo.model === undefined
					? {}
					: { defaultModel: callerInfo.model }),
			};
			const namesCallerProvider =
				reqProvider !== undefined &&
				mentionsProvider(reqProvider, [callerProvider]);
			const namesOtherByProviderArg =
				reqProvider !== undefined &&
				(!namesCallerProvider || mentionsProvider(reqProvider, otherDeclared));
			const namesOtherInModel =
				reqProvider === undefined &&
				reqModel !== undefined &&
				mentionsProvider(reqModel, otherDeclared);
			if (!namesOtherByProviderArg && !namesOtherInModel) {
				const fast = resolveAgentTarget(request, caller, [callerProvider]);
				if (fast.ok) return fast;
			}
		}

		const results = await inspectAll();
		const available = results.flatMap((result) =>
			result.connected ? [result.entry] : [],
		);
		const disconnected = results.flatMap((result) =>
			result.connected ? [] : [result.provider],
		);
		return resolveAgentTarget(request, caller, available, disconnected);
	};

	const tools: ToolPart = {
		instructions: INSTRUCTIONS,
		register(server, context) {
			server.registerTool(
				"worktree_list",
				{
					description:
						"Lists the current project's worktrees, their branches, paths and states.",
					inputSchema: z.object({}),
					annotations: { readOnlyHint: true },
				},
				async () => {
					const { project } = projectOf(context.worktree);
					const activeStates = states();
					const lines = [
						`Project: ${project.name} (default branch: ${project.defaultBranch})`,
						...project.worktrees.map((wt) => {
							const state = activeStates[wt.id] ?? "idle";
							const flags = [
								`state: ${state}`,
								...(wt.settled ? ["settled"] : []),
							].join(", ");
							const current = wt.id === context.worktree ? " (current)" : "";
							return `- ${wt.branch} | path: ${wt.path} | ${flags}${current}`;
						}),
					];
					return text(lines.join("\n"));
				},
			);

			server.registerTool(
				"worktree_agents",
				{
					description:
						"Lists the current chat's provider, model and effort, and all connected agent providers with their models.",
					inputSchema: z.object({
						refresh: z
							.boolean()
							.optional()
							.describe(
								"Re-inspect providers instead of using cached results.",
							),
					}),
					annotations: { readOnlyHint: true },
				},
				async ({ refresh }) => {
					if (refresh) resetCache();
					const caller =
						context.sessionId === undefined
							? undefined
							: sessionInfo(context.sessionId);
					const lines: string[] = [];
					if (caller !== undefined) {
						const modelDisplay = formatModelDisplay(
							caller.modelLabel,
							caller.model,
						);
						lines.push(
							[
								`Current chat: provider=${caller.provider}`,
								...(modelDisplay === undefined
									? []
									: [`model=${modelDisplay}`]),
								...(caller.effort === undefined
									? []
									: [`effort=${caller.effort}`]),
							].join(", "),
						);
					}
					const results = await inspectAll();
					for (const result of results) {
						if (result.connected) {
							const { id, title, defaultModel, models } = result.entry;
							const header = `${id} (${title}): connected${
								defaultModel === undefined ? "" : ` (default: ${defaultModel})`
							}`;
							const modelList =
								models.length === 0
									? "  Models: none reported"
									: `  Models: ${models
											.map(({ label, value }) => `${label} [${value}]`)
											.join(", ")}`;
							lines.push(`${header}\n${modelList}`);
						} else {
							const { id, title, state, reason } = result.provider;
							lines.push(`${id} (${title}): ${state} — ${reason}`);
						}
					}
					return text(lines.join("\n"));
				},
			);

			server.registerTool(
				"worktree_create",
				{
					description:
						"Creates a new git worktree in the current project and optionally starts an agent chat on it. When starting a chat, you MUST write a complete, self-contained handoff prompt because the new chat starts fresh without access to this conversation.",
					inputSchema: z.object({
						branch: z
							.string()
							.describe(
								"New git branch name to create (or empty string to check out `base` itself).",
							),
						base: z
							.string()
							.optional()
							.describe(
								"Local or remote branch to start from. Defaults to the project's default branch.",
							),
						prompt: z
							.string()
							.trim()
							.min(1)
							.optional()
							.describe(
								"Self-contained handoff prompt for the new worktree's chat. The worker starts a fresh session and CANNOT see this chat: include the full goal, agreed decisions, constraints, relevant file paths, and verification steps. Omit to create the worktree without starting a chat.",
							),
						provider: z
							.string()
							.trim()
							.min(1)
							.optional()
							.describe(
								"Agent provider id or name (e.g. claude, copilot, antigravity). Leave omitted to inherit the current chat's provider.",
							),
						model: z
							.string()
							.trim()
							.min(1)
							.optional()
							.describe(
								"Model id, label, version or thinking variant (e.g. sonnet, sonnet 4.6 without thinking, neon orchestrator). Leave omitted to inherit the current chat's model.",
							),
						effort: z
							.string()
							.trim()
							.min(1)
							.optional()
							.describe(
								"Thinking effort level (e.g. low, medium, high, max, none, off). Leave omitted to inherit the current chat's effort on the same provider.",
							),
					}),
				},
				async (input) => {
					if (
						context.sessionId !== undefined &&
						spawnedChats.has(context.sessionId) &&
						(sessionInfo(context.sessionId)?.promptCount ?? 0) <= 1
					) {
						throw new Error(
							"This chat was started automatically by worktree_create. Ask the user to confirm before creating another worktree.",
						);
					}

					const callerInfo =
						context.sessionId === undefined
							? undefined
							: sessionInfo(context.sessionId);

					let resolved: Extract<ResolvedTarget, { ok: true }> | undefined;
					if (input.prompt !== undefined) {
						const candidate = await resolveTarget(input, callerInfo);
						if (!candidate.ok) throw new Error(candidate.problem);
						// Pre-validate effort against the caller's known config options
						// when staying on the same provider and model so invalid effort
						// fails before creating an empty worktree on disk.
						if (
							callerInfo !== undefined &&
							candidate.provider === callerInfo.provider &&
							(candidate.model === undefined ||
								candidate.model === callerInfo.model) &&
							(candidate.effort !== undefined ||
								candidate.thinkingIntent !== undefined)
						) {
							const check = resolveEffortOption(callerInfo.configOptions, {
								effort: candidate.effort,
								thinkingIntent: candidate.thinkingIntent,
								explicit: candidate.effortExplicit,
								modelLabel: candidate.modelLabel ?? callerInfo.modelLabel,
							});
							if (!check.ok) throw new Error(check.problem);
						}
						resolved = candidate;
					}

					const { project } = projectOf(context.worktree);
					const base = clean(input.base) ?? project.defaultBranch;
					const created = await createWorktree({
						project: project.id,
						branch: input.branch,
						base,
					});
					if ("problem" in created) throw new Error(created.problem);
					const wt = created.worktree;
					const setup = setupStatus(wt.id);
					const setupState = setup === undefined ? "none" : await setup.state;

					if (input.prompt === undefined || resolved === undefined) {
						const suffix =
							setupState === "running"
								? "; setup steps are running."
								: setupState === "failed"
									? "; setup failed."
									: ".";
						return text(
							`Created worktree on branch ${wt.branch} at ${wt.path} (id: ${wt.id})${suffix}`,
						);
					}

					const promptText = input.prompt;
					const target = resolved;
					const startConfig: StartConfig = {
						...(target.model === undefined ? {} : { model: target.model }),
						...(target.modelLabel === undefined
							? {}
							: { modelLabel: target.modelLabel }),
						...(target.effort === undefined ? {} : { effort: target.effort }),
						...(target.thinkingIntent === undefined
							? {}
							: { thinkingIntent: target.thinkingIntent }),
						effortExplicit: target.effortExplicit,
					};

					const launch = async () => {
						const chatId = await startChat(wt.id, target.provider, startConfig);
						spawnedChats.add(chatId);
						await promptChat(chatId, promptText);
						return { chatId, started: sessionInfo(chatId) };
					};

					if (setupState === "failed") {
						const { problem }: { problem?: string } =
							setup === undefined ? {} : await setup.done;
						return text(
							`Created worktree on branch ${wt.branch} at ${wt.path} (id: ${wt.id}), but setup failed (${problem ?? "unknown error"}), so no chat was started.`,
						);
					}

					if (setupState === "none") {
						try {
							const { chatId, started } = await launch();
							return text(
								formatStartedSummary({
									wt,
									chatId,
									provider: started?.provider ?? target.provider,
									modelLabel: started?.modelLabel ?? target.modelLabel,
									model: started?.model ?? target.model,
									effort: started?.effort ?? target.effort,
									status: "running",
								}),
							);
						} catch (error) {
							const deleteBranch = input.branch.trim() !== "";
							const rollback = await rollbackWorktree(
								wt.id,
								deleteBranch ? "deleteBranch" : "remove",
								true,
							).catch((rollbackError: unknown) => ({
								problem: errorMessage(rollbackError),
							}));
							if (rollback.problem !== undefined) {
								log
									.forWorktree(wt.id)
									.warn(
										"rolling back worktree after failed chat start failed",
										{
											problem: rollback.problem,
										},
									);
							}
							throw error;
						}
					}

					void setup?.done.then(async ({ problem }) => {
						if (problem !== undefined) {
							log
								.forWorktree(wt.id)
								.warn("skipping deferred worktree chat after setup failed", {
									problem,
								});
							return;
						}
						if (!isWorktreeInUse(wt.id)) {
							log
								.forWorktree(wt.id)
								.info(
									"skipping deferred worktree chat; worktree is no longer active",
								);
							return;
						}
						try {
							await launch();
						} catch (error) {
							const message = errorMessage(error);
							log
								.forWorktree(wt.id)
								.error(
									"starting deferred worktree chat failed",
									errorData(error),
								);
							reportStartError(wt.id, target.provider, message);
						}
					});

					return text(
						formatStartedSummary({
							wt,
							provider: target.provider,
							modelLabel: target.modelLabel,
							model: target.model,
							effort: target.effort,
							status: "waiting_for_setup",
						}),
					);
				},
			);
		},
	};

	return {
		tools,
		invalidateProviders: resetCache,
	};
};
