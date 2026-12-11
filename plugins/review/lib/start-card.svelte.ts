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
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import * as z from "zod";
import {
	type ActiveChat,
	activeChatOf,
	type ModelChoice,
} from "./active-chat.ts";

// What the start card holds until Start review.
type StartForm = {
	// What the app found; undefined until core has answered.
	facts: ReviewStart | undefined;
	references: ReviewReference[];
	// The references switched off.
	off: SvelteSet<number>;
	provider: string;
	// Whether the user picked the agent, which nothing found later changes.
	picked: boolean;
	// The active chat's agent and its models; a review with that agent can
	// pick one of them.
	chat: ActiveChat | undefined;
	model: string | undefined;
	// Undefined until the user chose: then as the facts say.
	skill: boolean | undefined;
	focus: string;
	secondOpinion: boolean;
};

// An agent's models as the panel keeps them between its openings.
const storedChoice = z.object({
	configId: z.string(),
	value: z.string(),
	choices: z.array(z.object({ value: z.string(), label: z.string() })),
});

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
// the references, the agent and its model (docs/spec/14-review.md). It shows
// at once and fills in as core answers; an agent's models come from what
// the panel stored of them last, read again behind it.
export const createStartCard = ({
	panel,
	run,
	fail,
	review,
	providers,
}: {
	panel: PanelContext;
	// Runs an action as the panel's busy one, showing what fails.
	run(task: () => Promise<unknown>): Promise<void>;
	fail(reason: unknown): void;
	review(): ReviewView | null | undefined;
	providers(): readonly PluginProvider[];
}) => {
	let form = $state<StartForm>();
	// The models each agent offered when last asked; null for none.
	const models = new SvelteMap<string, ModelChoice | null>();
	const asked = new Set<string>();

	const offer = (provider: string, choice: ModelChoice | null) => {
		models.set(provider, choice);
		if (form?.provider === provider && form.model === undefined) {
			form.model = choice?.value;
		}
	};
	const loadModelsFor = (provider: string) => {
		if (provider === "" || asked.has(provider)) return;
		asked.add(provider);
		const key = `models:${provider}`;
		void panel.storage.get(key).then((stored) => {
			const kept = storedChoice.safeParse(stored);
			if (kept.success && !models.has(provider)) offer(provider, kept.data);
		}, fail);
		void panel.agents.inspect(provider).then(
			(report) => {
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
				offer(provider, choice);
				if (choice !== null) panel.storage.set(key, choice).catch(fail);
			},
			// An agent that cannot be asked offers no model here; the review
			// chat's own picker has it once it runs.
			() => offer(provider, null),
		);
	};
	// The models for the card's chosen agent: the active chat's when it is
	// that agent's, else what the agent offered.
	const modelChoice = (shown: StartForm) =>
		shown.chat?.provider === shown.provider && shown.chat.model !== undefined
			? shown.chat.model
			: (models.get(shown.provider) ?? undefined);
	const modelConfig = (shown: StartForm) => {
		const choice = modelChoice(shown);
		return choice === undefined || shown.model === undefined
			? undefined
			: { id: choice.configId, value: shown.model };
	};
	const choose = (shown: StartForm, provider: string) => {
		shown.provider = provider;
		shown.model =
			shown.chat?.provider === provider
				? shown.chat.model?.value
				: models.get(provider)?.value;
		loadModelsFor(provider);
	};

	// The agent the card starts on: for a second opinion one that is not the
	// review's; else the active chat's, the first that is ready, the first
	// that is there.
	const preferred = async (
		secondOpinion: boolean,
		chat: ActiveChat | undefined,
	) => {
		const statuses = await Promise.all(
			providers().map(async ({ id, title }) => ({
				id,
				title,
				status: await panel.agents.status(id),
			})),
		);
		const primary = review()?.agent;
		const others = statuses.filter(({ title }) => title !== primary);
		const found = secondOpinion
			? (others.find(({ status }) => status.state === "ready") ??
				others[0] ??
				statuses[0])
			: (statuses.find(({ id }) => id === chat?.provider) ??
				statuses.find(({ status }) => status.state === "ready") ??
				statuses.find(({ status }) => status.state !== "missing") ??
				statuses[0]);
		return found?.id;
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
			return (
				form !== undefined &&
				form.provider !== "" &&
				modelChoice(form) === undefined &&
				!models.has(form.provider)
			);
		},
		setProvider(provider: string) {
			if (form === undefined) return;
			form.picked = true;
			choose(form, provider);
		},
		// Opens the card at once; what the app found fills it in.
		open(secondOpinion: boolean) {
			form = {
				facts: undefined,
				references: [],
				off: new SvelteSet(),
				provider: "",
				picked: false,
				chat: undefined,
				model: undefined,
				skill: undefined,
				focus: "",
				secondOpinion,
			};
			const shown = form;
			const first = providers()[0]?.id;
			if (first !== undefined) choose(shown, first);
			panel.review.prepare().then((facts) => {
				// Before the ones the user added while it was read.
				shown.references = [...facts.references, ...shown.references];
				shown.off = new SvelteSet(
					[...shown.off].map((index) => index + facts.references.length),
				);
				shown.facts = facts;
			}, fail);
			readActiveChat(panel.agents)
				.then(async (chat) => {
					shown.chat = chat;
					const provider = await preferred(secondOpinion, chat);
					if (provider !== undefined && !shown.picked) choose(shown, provider);
				})
				.catch(fail);
		},
		close() {
			form = undefined;
		},
		begin() {
			const shown = form;
			if (shown === undefined || shown.provider === "") return;
			const skill = shown.skill ?? shown.facts?.skill ?? false;
			void run(async () => {
				if (shown.secondOpinion) {
					await panel.review.secondOpinion({
						provider: shown.provider,
						skill,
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
						skill,
						config: modelConfig(shown),
					});
				}
				if (form === shown) form = undefined;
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
			if (form?.facts !== undefined) {
				form.facts = { ...form.facts, tools: "on" };
			}
		},
	};
};
