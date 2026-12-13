import type { MessageThread, ThreadPage } from "@yaa/contracts/messages";
import * as z from "zod";

// What Microsoft Graph returns for Teams channels and Outlook mail, read
// into the messages category's shapes (docs/spec/04-connectors.md,
// Messages).

const graphUser = z
	.object({
		user: z
			.object({ displayName: z.string().nullable() })
			.nullable()
			.optional(),
		application: z
			.object({ displayName: z.string().nullable() })
			.nullable()
			.optional(),
	})
	.nullable()
	.optional();

const chatMessage = z.object({
	id: z.string(),
	messageType: z.string().optional(),
	subject: z.string().nullable().optional(),
	createdDateTime: z.string(),
	lastModifiedDateTime: z.string().nullable().optional(),
	deletedDateTime: z.string().nullable().optional(),
	webUrl: z.string().nullable().optional(),
	from: graphUser,
	body: z.object({ contentType: z.string(), content: z.string() }),
});

export const rootMessage = chatMessage.extend({
	replies: z.array(chatMessage).default([]),
});

export const messagesPage = z.object({
	value: z.array(rootMessage),
	"@odata.nextLink": z.string().optional(),
});

export const mailMessage = z.object({
	id: z.string(),
	subject: z.string().nullable(),
	receivedDateTime: z.string(),
	webLink: z.string().optional(),
	from: z
		.object({
			emailAddress: z.object({
				name: z.string().optional(),
				address: z.string().optional(),
			}),
		})
		.nullable()
		.optional(),
	body: z.object({ contentType: z.string(), content: z.string() }),
});

export const mailPage = z.object({
	value: z.array(mailMessage),
	"@odata.nextLink": z.string().optional(),
});

const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
};

// The text of an HTML body: paragraphs and line breaks kept, tags dropped,
// entities read.
export const htmlText = (html: string): string =>
	html
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
		.replace(/<li[^>]*>/gi, "- ")
		.replace(/<[^>]+>/g, "")
		.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
			if (name.startsWith("#x") || name.startsWith("#X")) {
				return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
			}
			if (name.startsWith("#")) {
				return String.fromCodePoint(Number(name.slice(1)));
			}
			return ENTITIES[name.toLowerCase()] ?? entity;
		})
		.replace(/[ \t]+\n/g, "\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();

const bodyText = (body: { contentType: string; content: string }) =>
	body.contentType.toLowerCase() === "html"
		? htmlText(body.content)
		: body.content.trim();

const author = (from: z.infer<typeof graphUser>) =>
	from?.user?.displayName ?? from?.application?.displayName ?? "Someone";

const at = (iso: string) => Date.parse(iso);

const isPost = (message: z.infer<typeof chatMessage>) =>
	(message.messageType ?? "message") === "message" &&
	message.deletedDateTime == null;

// A channel post with its replies as a thread; null for a system event or
// a deleted post. It changed when its last message was written or edited.
export const channelThread = (
	root: z.infer<typeof rootMessage>,
): MessageThread | null => {
	if (!isPost(root)) return null;
	const messages = [root, ...root.replies.filter(isPost)]
		.map((message) => ({
			id: message.id,
			author: author(message.from),
			text: bodyText(message.body),
			sentAt: at(message.createdDateTime),
			...(message.webUrl == null ? {} : { url: message.webUrl }),
		}))
		.sort((a, b) => a.sentAt - b.sentAt);
	const changed = [root, ...root.replies].map((message) =>
		at(message.lastModifiedDateTime ?? message.createdDateTime),
	);
	return {
		id: root.id,
		subject: root.subject?.trim() || null,
		...(root.webUrl == null ? {} : { url: root.webUrl }),
		messages,
		changedAt: Math.max(...changed),
	};
};

// The threads changed after the cursor, from those Graph lists newest
// first: the oldest `limit` of them, and the cursor after the last given.
export const threadsAfter = (
	newestFirst: readonly MessageThread[],
	cursor: string | null,
	limit: number,
): ThreadPage => {
	const since = cursor === null ? -1 : Number(cursor);
	const changed = newestFirst
		.filter(({ changedAt }) => changedAt > since)
		.sort((a, b) => a.changedAt - b.changedAt);
	const page = changed.slice(0, limit);
	return {
		threads: page,
		cursor: String(page.at(-1)?.changedAt ?? since),
		more: changed.length > limit,
	};
};

// A mail as a thread of one message.
export const mailThread = (
	mail: z.infer<typeof mailMessage>,
): MessageThread => {
	const sender = mail.from?.emailAddress;
	return {
		id: mail.id,
		subject: mail.subject?.trim() || null,
		...(mail.webLink === undefined ? {} : { url: mail.webLink }),
		messages: [
			{
				id: mail.id,
				author: sender?.name || sender?.address || "Someone",
				text: bodyText(mail.body),
				sentAt: at(mail.receivedDateTime),
				...(mail.webLink === undefined ? {} : { url: mail.webLink }),
			},
		],
		changedAt: at(mail.receivedDateTime),
	};
};

// Whether a sign-in error says the tenant's admin has to consent first:
// AADSTS65001 (consent required) and AADSTS90094 (admin approval).
export const needsAdminConsent = (description: string) =>
	/AADSTS(65001|90094|90099)/.test(description) ||
	/admin(istrator)? (consent|approval)/i.test(description);

// A channel's id as this connector gives it: the team's and the channel's,
// which Graph needs both of.
export const teamChannelId = (team: string, channel: string) =>
	`${team}|${channel}`;

export const parseTeamChannel = (id: string) => {
	const at = id.indexOf("|");
	if (at <= 0) return null;
	return { team: id.slice(0, at), channel: id.slice(at + 1) };
};

export const INBOX = "mail:inbox";
