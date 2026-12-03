import type { AgentEvent } from "@yaa/contracts/agent-events";

// What the app says of a session: its agent, and its events so far.
type Session = {
	sessionId: string;
	provider: string;
	events: readonly AgentEvent[];
};

// A config option of the active chat that a review chat can take too.
export type ModelChoice = {
	configId: string;
	value: string;
	choices: readonly { value: string; label: string }[];
};

// The worktree's active chat: its agent, and the models it offers with the
// one it uses, which a review defaults to (docs/spec/14-review.md).
export type ActiveChat = { provider: string; model: ModelChoice | undefined };

type ConfigEvent = Extract<AgentEvent, { type: "config" }>;

export const activeChatOf = (
	news: readonly Session[],
	active: string | undefined,
): ActiveChat | undefined => {
	const session = news.find(({ sessionId }) => sessionId === active);
	if (session === undefined) return undefined;
	const config = session.events.findLast(
		(event): event is ConfigEvent => event.type === "config",
	);
	const option = config?.options.find(({ category }) => category === "model");
	const model =
		option === undefined ||
		typeof option.value !== "string" ||
		option.choices === undefined
			? undefined
			: {
					configId: option.id,
					value: option.value,
					choices: option.choices.map(({ value, label }) => ({
						value,
						label,
					})),
				};
	return { provider: session.provider, model };
};
