import type { BotChannel } from "@yaa/contracts/bots";
import type { ChannelMessage, MessageThread } from "@yaa/contracts/messages";
import type { ChannelListening } from "../storage/bot-store.ts";

// Where a bot listens after its channels changed: a channel it kept goes on
// where it got to; a new one starts afresh.
export const listeningFor = (
	channels: readonly BotChannel[],
	before: readonly ChannelListening[],
): ChannelListening[] =>
	channels.map(
		({ connector, channel }) =>
			before.find(
				(one) => one.connector === connector && one.channel === channel,
			) ?? {
				connector,
				channel,
				cursor: null,
				heardUntil: 0,
				heard: 0,
				sent: [],
			},
	);

// The messages in these threads a bot has not heard yet: sent after what it
// heard last and not its own replies, oldest first.
export const heardMessages = (
	threads: readonly MessageThread[],
	heardUntil: number,
	sent: ReadonlySet<string>,
): { thread: MessageThread; message: ChannelMessage }[] =>
	threads
		.flatMap((thread) =>
			thread.messages
				.filter(({ id, sentAt }) => sentAt > heardUntil && !sent.has(id))
				.map((message) => ({ thread, message })),
		)
		.sort((a, b) => a.message.sentAt - b.message.sentAt);
