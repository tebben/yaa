import * as z from "zod";
import { modelChoice } from "./lib/settings/setting-spec.ts";
import { messageChannel } from "./messages.ts";
import { workflowScope } from "./workflow.ts";

// Bots (docs/spec/16-knowledge-base.md, Bots): an identity that listens on
// channels of messages connectors and answers with a workflow of its
// project, reading the spaces granted to it.

export const botChannel = z.object({
	connector: z.string().min(1),
	channel: z.string().min(1),
	// The channel's name when it was picked, shown while the connector is
	// signed out.
	name: z.string(),
});

// What the user sets on a bot's page.
export const botInput = z.object({
	name: z.string().trim().min(1).max(60),
	project: z.string().min(1),
	// The workflow each new message starts, one the project offers.
	workflow: z.object({ scope: workflowScope, id: z.string().min(1) }),
	// The model its answers come from: an agent's or a model server's. A
	// bot reads no local-only space, whatever model it uses.
	model: modelChoice,
	// Who it is and how it answers, before every question.
	instructions: z.string().max(4000).default(""),
	channels: z.array(botChannel).max(10),
	// Listening: polling its channels and starting its workflow.
	enabled: z.boolean(),
});

// How a bot's listening goes, per channel.
export const botChannelState = z.object({
	connector: z.string(),
	channel: z.string(),
	lastPoll: z.number().nullable(),
	// Messages it heard since it began listening.
	heard: z.number().int(),
	error: z.string().nullable(),
});

export const botView = botInput.extend({
	id: z.string(),
	// Its scratch space and the spaces granted to it.
	space: z.string(),
	granted: z.array(z.string()),
	// Whether a reply waits for the user to approve it, which it does while
	// the bot reads any space beyond its scratch (untrusted-input rule).
	repliesAsk: z.boolean(),
	listening: z.array(botChannelState),
});

// The channels a bot may listen on, by messages connector.
export const channelChoices = z.object({
	connector: z.string(),
	title: z.string(),
	channels: z.array(messageChannel),
	// Why its channels could not be read, such as being signed out.
	problem: z.string().nullable(),
});

export const botRequests = {
	"bots.list": {
		params: z.object({}),
		result: z.object({ bots: z.array(botView) }),
	},
	// Adds a bot, or changes the one `id` names.
	"bots.save": {
		params: z.object({ id: z.string().optional(), bot: botInput }),
		result: z.object({ bot: botView }),
	},
	// Removes the bot; its scratch space stays in the knowledge base.
	"bots.remove": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
	"bots.channels": {
		params: z.object({}),
		result: z.object({ connectors: z.array(channelChoices) }),
	},
};

export const botEvents = {
	"bots.changed": z.object({}),
};

export type BotChannel = z.infer<typeof botChannel>;
export type BotInput = z.infer<typeof botInput>;
export type BotView = z.infer<typeof botView>;
export type BotChannelState = z.infer<typeof botChannelState>;
export type ChannelChoices = z.infer<typeof channelChoices>;
