import type { BotInput, BotView, ChannelChoices } from "@yaa/contracts/bots";
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";

// What the Bots page shows of each bot (docs/spec/16-knowledge-base.md,
// Bots).

// The template a project's first bot workflow comes from.
export const BOT_TEMPLATE = "answer-as-a-bot";

// The workflows a bot of the project may run: the project's own and the
// app's not turned off there, that answer a message.
export const botWorkflows = (
	workflows: readonly WorkflowEntry[],
	project: string,
) =>
	workflows.filter(
		(entry) =>
			entry.definition !== null &&
			(entry.project === project ||
				(entry.project === null && !entry.offIn.includes(project))) &&
			Object.values(entry.definition.steps).some(
				({ type }) => type === "bot.answer" || type === "message.reply",
			),
	);

// The name of the workflow the bot runs, or its id once it is gone.
export const botWorkflowName = (
	workflows: readonly WorkflowEntry[],
	bot: Pick<BotInput, "project" | "workflow">,
) =>
	workflows.find(
		(entry) =>
			entry.id === bot.workflow.id &&
			entry.scope === bot.workflow.scope &&
			(entry.scope === "app" || entry.project === bot.project),
	)?.name ?? bot.workflow.id;

// How the bot listens, in a few words.
export const botStatus = (
	bot: BotView,
): { label: string; tone: "on" | "off" | "error" } => {
	const failing = bot.listening.find(({ error }) => error !== null);
	if (!bot.enabled) return { label: "Off", tone: "off" };
	if (bot.channels.length === 0) {
		return { label: "No channels", tone: "error" };
	}
	if (failing?.error != null) return { label: failing.error, tone: "error" };
	return {
		label: `Listening on ${bot.channels.length} ${bot.channels.length === 1 ? "channel" : "channels"}`,
		tone: "on",
	};
};

// What the bot reads and whether its replies wait for the user.
export const readsLine = (bot: Pick<BotView, "granted" | "repliesAsk">) =>
	bot.repliesAsk
		? `Reads its own space and ${bot.granted.length} more, so each reply waits for you in the Inbox.`
		: "Reads only its own space, so it replies without asking. Granting it another space makes each reply wait for you.";

export const blankBot = (project: string): BotInput => ({
	name: "",
	project,
	workflow: { scope: "project", id: "" },
	model: { provider: "", model: "" },
	instructions: "",
	channels: [],
	enabled: false,
});

// Why the bot cannot be saved as it is, or null.
export const botProblem = (bot: BotInput): string | null => {
	if (bot.name.trim() === "") return "Give it a name";
	if (bot.workflow.id === "") return "Pick the workflow it runs";
	if (bot.model.provider === "") return "Pick the model it answers with";
	if (bot.enabled && bot.channels.length === 0) {
		return "Pick a channel for it to listen on";
	}
	return null;
};

// The bot as its page edits it.
export const botInputOf = (bot: BotView): BotInput => ({
	name: bot.name,
	project: bot.project,
	workflow: bot.workflow,
	model: bot.model,
	instructions: bot.instructions,
	channels: bot.channels,
	enabled: bot.enabled,
});

// A value as JSON with its keys sorted, so key order never counts.
const canonical = (value: unknown): string =>
	Array.isArray(value)
		? `[${value.map(canonical).join(",")}]`
		: typeof value === "object" && value !== null
			? `{${Object.entries(value)
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([key, one]) => `${JSON.stringify(key)}:${canonical(one)}`)
					.join(",")}}`
			: JSON.stringify(value);

// Whether the draft differs from the bot as saved.
export const botChanged = (draft: BotInput, saved: BotView) =>
	canonical(draft) !== canonical(botInputOf(saved));

// The channels on offer, the ones the bot has that are gone kept by name
// and marked as no longer listed.
export const channelGroups = (
	choices: readonly ChannelChoices[],
	chosen: BotInput["channels"],
) =>
	choices.map((group) => ({
		...group,
		channels: [
			...group.channels.map((channel) => ({ ...channel, listed: true })),
			...chosen
				.filter(
					(one) =>
						one.connector === group.connector &&
						!group.channels.some(({ id }) => id === one.channel),
				)
				.map((one) => ({
					id: one.channel,
					name: one.name,
					kind: "chat" as const,
					canReply: false,
					listed: false,
				})),
		],
	}));
