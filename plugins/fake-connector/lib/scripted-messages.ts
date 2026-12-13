import type {
	MessageChannel,
	MessageThread,
	ThreadPage,
} from "@yaa/contracts/messages";

// A scripted chat and mailbox for the demo (docs/spec/04-connectors.md,
// Messages): a team's channels with a few threads, and a question that
// arrives a minute after a bot starts listening in General, so it hears
// something.

const MINUTE = 60_000;

const CHANNELS: MessageChannel[] = [
	{
		id: "platform/general",
		name: "Platform › General",
		kind: "chat",
		canReply: true,
	},
	{
		id: "platform/deploys",
		name: "Platform › Deploys",
		kind: "chat",
		canReply: true,
	},
	{ id: "inbox", name: "Inbox", kind: "mail", canReply: true },
];

type Seed = {
	channel: string;
	id: string;
	subject: string | null;
	// Minutes before start; for one that `waits`, minutes after a bot
	// starts listening in its channel.
	messages: [author: string, text: string, minutes: number][];
	waits?: true;
};

const SEEDS: Seed[] = [
	{
		channel: "platform/deploys",
		id: "deploy-window",
		subject: "Deploy window",
		messages: [
			[
				"Priya Shah",
				"Reminder: we deploy the API to the company cloud on Tuesdays after standup. No deploys on Fridays.",
				-3 * 24 * 60,
			],
			["Tom de Vries", "Does that include hotfixes?", -3 * 24 * 60 + 20],
			[
				"Priya Shah",
				"Hotfixes can go any day, with a second reviewer on the PR.",
				-3 * 24 * 60 + 35,
			],
		],
	},
	{
		channel: "platform/general",
		id: "cache-flakes",
		subject: null,
		messages: [
			[
				"Sam Okafor",
				"The cache tests in notes-api flake on CI again. Rerunning fixes it.",
				-26 * 60,
			],
		],
	},
	{
		channel: "inbox",
		id: "mail-quota",
		subject: "Storage quota for the staging bucket",
		messages: [
			[
				"Cloud team",
				"The staging bucket is at 85% of its quota. Please clean up old build artefacts before Friday.",
				-5 * 60,
			],
		],
	},
	{
		channel: "platform/general",
		id: "deploy-question",
		subject: null,
		messages: [
			[
				"Lena Fischer",
				"Can I deploy the notes-api fix this afternoon? It is Thursday.",
				1,
			],
		],
		waits: true,
	},
];

export const createScriptedMessages = (now: () => number) => {
	const started = now();
	// When a bot first read each channel from what it has now.
	const listening = new Map<string, number>();
	const replies = new Map<string, { id: string; text: string; at: number }[]>();
	let sent = 0;

	const threads = (channel: string): MessageThread[] =>
		SEEDS.filter(
			(seed) =>
				seed.channel === channel &&
				(seed.waits !== true || listening.has(channel)),
		)
			.map((seed): MessageThread => {
				const from =
					seed.waits === true ? (listening.get(channel) ?? started) : started;
				const messages = [
					...seed.messages.map(([author, text, minutes], index) => ({
						id: `${seed.id}-${index}`,
						author,
						text,
						sentAt: from + minutes * MINUTE,
					})),
					...(replies.get(seed.id) ?? []).map(({ id, text, at }) => ({
						id,
						author: "You",
						text,
						sentAt: at,
					})),
				].filter(({ sentAt }) => sentAt <= now());
				return {
					id: seed.id,
					subject: seed.subject,
					messages,
					changedAt: Math.max(0, ...messages.map(({ sentAt }) => sentAt)),
				};
			})
			.filter((thread) => thread.messages.length > 0)
			.sort((a, b) => a.changedAt - b.changedAt);

	const known = (channel: string) => {
		if (!CHANNELS.some(({ id }) => id === channel)) {
			throw new Error(`There is no channel ${channel}`);
		}
	};

	return {
		"messages.channels": () => ({ channels: CHANNELS }),
		"messages.threads": ({
			channel,
			cursor,
			limit,
			recent,
		}: {
			channel: string;
			cursor: string | null;
			limit: number;
			recent: boolean;
		}): ThreadPage => {
			known(channel);
			const all = threads(channel);
			if (recent && cursor === null) {
				if (!listening.has(channel)) listening.set(channel, now());
				return {
					threads: [],
					cursor: String(all.at(-1)?.changedAt ?? 0),
					more: false,
				};
			}
			const since = cursor === null ? -1 : Number(cursor);
			const changed = all.filter(({ changedAt }) => changedAt > since);
			const page = changed.slice(0, limit);
			return {
				threads: page,
				cursor: String(page.at(-1)?.changedAt ?? since),
				more: changed.length > limit,
			};
		},
		"messages.reply": ({
			channel,
			thread,
			text,
		}: {
			channel: string;
			thread: string;
			text: string;
		}) => {
			known(channel);
			if (
				!SEEDS.some((seed) => seed.id === thread && seed.channel === channel)
			) {
				throw new Error(`There is no thread ${thread} in ${channel}`);
			}
			sent += 1;
			const id = `reply-${sent}`;
			replies.set(thread, [
				...(replies.get(thread) ?? []),
				{ id, text, at: now() },
			]);
			return { message: id };
		},
	};
};
