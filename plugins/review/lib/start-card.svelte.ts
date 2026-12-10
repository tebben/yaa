import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { Disposable } from "@yaa/contracts/protocol";
import type {
	ReviewReference,
	ReviewStart,
	ReviewView,
} from "@yaa/contracts/review";
import type {
	PanelAgents,
	PanelContext,
	SessionNews,
} from "@yaa/plugin-api/ui";
import { SvelteSet } from "svelte/reactivity";
import {
	type ActiveChat,
	activeChatOf,
	type ModelChoice,
} from "./active-chat.ts";

// What the start card holds until Start review.
type StartForm = {
	facts: ReviewStart;
	references: ReviewReference[];
	// The references switched off.
	off: SvelteSet<number>;
	provider: string;
	// The active chat's agent and its models; a review with that agent can
	// pick one of them.
	chat: ActiveChat | undefined;
	model: string | undefined;
	skill: boolean;
	focus: string;
	secondOpinion: boolean;
};

// Cached model lists per provider across start-card opens so picking an agent
// shows its models without waiting for a new probe every time.
const inspectedModels = new Map<string, ModelChoice | null>();

// Reads the worktree's active chat once.
const readActiveChat = (agents: PanelAgents): Promise<ActiveChat | undefined> =>
	new Promise((resolve, reject) => {
		let active: { id: string | undefined } | undefined;
		let news: readonly SessionNews[] | undefined;
		const watching: Disposable[] = [];
		const settle = () => {
			if (active === undefined || news === undefined) return;
			resolve(activeChatOf(news, active.id));
			queueMicrotask(() => {
				for (const one of watching) one.dispose();
			});
		};
		watching.push(
			agents.watchActive((id) => {
				active ??= { id };
				settle();
			}, reject),
			agents.subscribe((first) => {
				news ??= first;
				settle();
			}, reject),
		);
	});

// The card that starts a review or a second opinion: what the app found,
// the references, the agent and its model (docs/spec/14-review.md).
export const createStartCard = ({
	panel,
	run,
	review,
	providers,
}: {
	panel: PanelContext;
	// Runs an action as the panel's busy one, showing what fails.
	run(task: () => Promise<unknown>): Promise<void>;
	review(): ReviewView | null | undefined;
	providers(): readonly PluginProvider[];
}) => {
	let form = $state<StartForm>();
	let loadingModels = $state(false);
	let modelRevision = $state(0);

	const loadModelsFor = (provider: string) => {
		if (provider === "") return;
		if (form?.chat?.provider === provider && form.chat.model !== undefined) {
			if (form.model === undefined) form.model = form.chat.model.value;
			return;
		}
		if (inspectedModels.has(provider)) {
			const cached = inspectedModels.get(provider);
			if (form?.provider === provider && cached) {
				form.model = cached.value;
			}
			return;
		}
		loadingModels = true;
		void panel.agents
			.inspect(provider)
			.then((report) => {
				const choice: ModelChoice | null =
					report.state === "connected" &&
					report.models.length > 0 &&
					report.modelConfigId !== undefined
						? {
								configId: report.modelConfigId,
								value: report.model ?? report.models[0]?.value ?? "",
								choices: report.models,
							}
						: null;
				inspectedModels.set(provider, choice);
				modelRevision += 1;
				if (form?.provider === provider && choice !== null) {
					form.model = choice.value;
				}
			})
			.catch(() => {
				inspectedModels.set(provider, null);
				modelRevision += 1;
			})
			.finally(() => {
				if (form?.provider === provider) loadingModels = false;
			});
	};
	// The models for the card's chosen agent: from the active chat if it
	// matches, otherwise from the cached provider inspection.
	const modelChoice = (shown: StartForm) => {
		void modelRevision;
		if (
			shown.chat?.provider === shown.provider &&
			shown.chat.model !== undefined
		) {
			return shown.chat.model;
		}
		return inspectedModels.get(shown.provider) ?? undefined;
	};
	const modelConfig = (shown: StartForm) => {
		const choice = modelChoice(shown);
		return choice === undefined || shown.model === undefined
			? undefined
			: { id: choice.configId, value: shown.model };
	};

	return {
		get form() {
			return form;
		},
		// The models the card offers for its agent.
		get models() {
			return form === undefined ? undefined : modelChoice(form);
		},
		get loadingModels() {
			return loadingModels;
		},
		setProvider(provider: string) {
			if (form === undefined) return;
			form.provider = provider;
			form.model = undefined;
			loadModelsFor(provider);
		},
		// Opens the card with what the app found.
		open: (secondOpinion: boolean) =>
			run(async () => {
				const [facts, statuses, chat] = await Promise.all([
					panel.review.prepare(),
					Promise.all(
						providers().map(async ({ id, title }) => ({
							id,
							title,
							status: await panel.agents.status(id),
						})),
					),
					readActiveChat(panel.agents),
				]);
				const primary = review()?.agent;
				// For a second opinion, prefer a ready agent different from the
				// primary review's agent; otherwise the active chat's agent, else
				// the first ready.
				const active = secondOpinion
					? (
							statuses.find(
								({ title, status }) =>
									title !== primary && status.state === "ready",
							) ??
							statuses.find(({ title }) => title !== primary) ??
							statuses[0]
						)?.id
					: (
							statuses.find(({ id }) => id === chat?.provider) ??
							statuses.find(({ status }) => status.state === "ready") ??
							statuses.find(({ status }) => status.state !== "missing") ??
							statuses[0]
						)?.id;
				const provider = active ?? "";
				form = {
					facts,
					references: [...facts.references],
					off: new SvelteSet(),
					provider,
					chat,
					model: chat?.provider === provider ? chat.model?.value : undefined,
					skill: facts.skill,
					focus: "",
					secondOpinion,
				};
				loadModelsFor(provider);
			}),
		close() {
			form = undefined;
		},
		begin() {
			const shown = form;
			if (shown === undefined || shown.provider === "") return;
			void run(async () => {
				if (shown.secondOpinion) {
					await panel.review.secondOpinion({
						provider: shown.provider,
						skill: shown.skill,
						config: modelConfig(shown),
					});
				} else {
					await panel.review.start({
						provider: shown.provider,
						// Plain data: the request crosses to the plugin host.
						references: $state
							.snapshot(shown.references)
							.filter((_, index) => !shown.off.has(index)),
						focus: shown.focus,
						skill: shown.skill,
						config: modelConfig(shown),
					});
				}
				form = undefined;
			});
		},
		// A reference for the card while it is open, else for the review.
		addReference(reference: ReviewReference) {
			if (form !== undefined) {
				form.references = [...form.references, reference];
				return;
			}
			void run(() => panel.review.addReference(reference));
		},
		// The agent got the review tools.
		toolsOn() {
			if (form !== undefined) form.facts = { ...form.facts, tools: "on" };
		},
	};
};
