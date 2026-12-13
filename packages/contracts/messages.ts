import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";

// The messages category of connectors (docs/spec/04-connectors.md,
// Messages): chat channels and mail folders that a knowledge base source
// reads and a bot reads and answers on (docs/spec/16-knowledge-base.md).

// A channel as its connector names it: a Teams channel, a mail folder.
// `id` is the connector's own and stays while the channel is renamed.
export const messageChannel = z.object({
	id: z.string().min(1),
	// Where it is, as people say it: "Engineering › General", "Inbox".
	name: z.string().min(1),
	kind: z.enum(["chat", "mail"]),
	// Whether the connector can post a reply in its threads.
	canReply: z.boolean(),
	url: z.string().optional(),
});

export const channelMessage = z.object({
	id: z.string().min(1),
	author: z.string(),
	// Markdown, whatever the service writes it in.
	text: z.string(),
	sentAt: z.number(),
	url: z.string().optional(),
});

// A thread: a channel post with its replies, or a mail conversation. Its
// messages oldest first; `changedAt` moves whenever one is added or changed.
export const messageThread = z.object({
	id: z.string().min(1),
	// A mail's subject or a post's subject line, if it has one.
	subject: z.string().nullable(),
	url: z.string().optional(),
	messages: z.array(channelMessage).min(1),
	changedAt: z.number(),
});

// What a channel gives from a cursor on, as a source's items do
// (docs/spec/16-knowledge-base.md, Sources): the threads changed since,
// least recently changed first, and the cursor to start the next page
// from, which is the connector's own, such as a delta link or a mail UID.
export const threadPage = z.object({
	threads: z.array(messageThread),
	cursor: z.string().nullable(),
	more: z.boolean(),
});

export const messagesProtocol = defineProtocol({
	requests: {
		// The channels the signed-in account can read.
		"messages.channels": {
			params: z.object({}),
			result: z.object({ channels: z.array(messageChannel) }),
		},
		// At most `limit` threads changed after `cursor`; null starts at the
		// beginning, or, with `recent`, at what the channel has now, so a
		// bot only hears what comes after it starts listening.
		"messages.threads": {
			params: z.object({
				channel: z.string().min(1),
				cursor: z.string().nullable(),
				limit: z.number().int().min(1).max(50),
				recent: z.boolean().default(false),
			}),
			result: threadPage,
		},
		// Posts a reply in a thread, as the signed-in account; the reply's id.
		"messages.reply": {
			params: z.object({
				channel: z.string().min(1),
				thread: z.string().min(1),
				text: z.string().min(1),
			}),
			result: z.object({ message: z.string() }),
		},
	},
	events: {},
});

// A knowledge base source's ref for a channel: `<connector>/<channel>`. A
// connector's id has no slash; a channel's, such as a mail folder, may.
export const channelRef = (connector: string, channel: string) =>
	`${connector}/${channel}`;

export const parseChannelRef = (ref: string) => {
	const at = ref.indexOf("/");
	if (at <= 0 || at === ref.length - 1) {
		throw new Error(`Not a channel: ${ref}`);
	}
	return { connector: ref.slice(0, at), channel: ref.slice(at + 1) };
};

// The text of a thread as the knowledge base keeps it and a bot reads it:
// the subject, then each message under who wrote it and when.
export const threadMarkdown = (thread: MessageThread): string => {
	const when = (at: number) => new Date(at).toISOString().slice(0, 16);
	return [
		thread.subject === null ? null : `# ${thread.subject}`,
		...thread.messages.map(
			(message) =>
				`### ${message.author}, ${when(message.sentAt).replace("T", " ")}\n\n${message.text.trim()}`,
		),
	]
		.filter((part) => part !== null)
		.join("\n\n");
};

export type MessageChannel = z.infer<typeof messageChannel>;
export type ChannelMessage = z.infer<typeof channelMessage>;
export type MessageThread = z.infer<typeof messageThread>;
export type ThreadPage = z.infer<typeof threadPage>;
export type MessagesProtocol = typeof messagesProtocol;
