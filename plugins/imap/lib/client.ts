import type {
	MessageChannel,
	MessagesProtocol,
	MessageThread,
	ThreadPage,
} from "@yaa/contracts/messages";
import type { Handlers } from "@yaa/contracts/server";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type PluginBackend,
} from "@yaa/plugin-api";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import * as z from "zod";
import { formatCursor, lastUid, nextUids } from "./cursor.ts";

type Context = Parameters<PluginBackend["activate"]>[0];

const PASSWORD_KEY = "password";
const CONFIG_KEY = "config";
const HOW =
	"Enter your mail server, account and password; an app password where your provider asks for one.";

const config = z.object({
	host: z.string().min(1),
	port: z.number().int().min(1).max(65535),
	user: z.string().min(1),
});

type Config = z.infer<typeof config>;

// Mail over IMAP, read only (docs/spec/04-connectors.md, Messages): each
// mailbox is a channel and each mail a thread of one; yaa never changes
// the mailbox, not even a mail's Seen flag.
export const createImap = ({ secrets, storage }: Context) => {
	const stored = async () => {
		const parsed = config.safeParse(await storage.get(CONFIG_KEY));
		return parsed.success ? parsed.data : undefined;
	};

	const open = async (settings: Config, password: string) => {
		const client = new ImapFlow({
			host: settings.host,
			port: settings.port,
			secure: settings.port === 993,
			auth: { user: settings.user, pass: password },
			logger: false,
		});
		try {
			await client.connect();
		} catch (error) {
			throw new ConnectorError(
				"auth",
				`${settings.host} refused the sign-in: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		return client;
	};

	// Runs `work` on a connection, logged out after.
	const connected = async <T>(work: (client: ImapFlow) => Promise<T>) => {
		const settings = await stored();
		const password = await secrets.get(PASSWORD_KEY);
		if (settings === undefined || password === undefined) {
			throw new ConnectorError(
				"auth",
				"IMAP mail is signed out. Sign in from Settings › Connectors.",
			);
		}
		const client = await open(settings, password);
		try {
			return await work(client);
		} finally {
			await client.logout().catch(() => undefined);
		}
	};

	const authStatus = async (): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			return {
				state: "signed-out",
				how: `The operating system keyring is unavailable (${keyring.backend}). Enable one to keep a mail password.`,
			};
		}
		const settings = await stored();
		if (
			settings === undefined ||
			(await secrets.get(PASSWORD_KEY)) === undefined
		) {
			return { state: "signed-out", how: HOW };
		}
		return {
			state: "connected",
			account: settings.user,
			details: { Server: `${settings.host}:${settings.port}` },
		};
	};

	const signIn = async (
		values: Readonly<Record<string, string>>,
	): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			throw new Error(
				`The operating system keyring is unavailable (${keyring.backend}), so yaa cannot keep the password.`,
			);
		}
		const [host, port] = (values["server"] ?? "").trim().split(":");
		const settings = config.parse({
			host: host ?? "",
			port: port === undefined || port === "" ? 993 : Number(port),
			user: (values["user"] ?? "").trim(),
		});
		const password = values["password"] ?? "";
		const client = await open(settings, password);
		await client.logout().catch(() => undefined);
		await secrets.set(PASSWORD_KEY, password);
		await storage.set(CONFIG_KEY, settings);
		return authStatus();
	};

	const signOut = async (): Promise<ConnectorAuthStatus> => {
		await secrets.delete(PASSWORD_KEY);
		await storage.set(CONFIG_KEY, undefined);
		return { state: "signed-out", how: HOW };
	};

	const channels = (): Promise<MessageChannel[]> =>
		connected(async (client) =>
			(await client.list())
				.filter(({ flags }) => !flags.has("\\Noselect"))
				.map(({ path }) => ({
					id: path,
					name: path,
					kind: "mail" as const,
					canReply: false,
				})),
		);

	const threads = (
		mailbox: string,
		cursor: string | null,
		limit: number,
		recent: boolean,
	): Promise<ThreadPage> =>
		connected(async (client) => {
			const lock = await client.getMailboxLock(mailbox, { readOnly: true });
			try {
				const opened = client.mailbox;
				if (opened === false) throw new Error(`${mailbox} did not open`);
				const validity = opened.uidValidity;
				if (recent) {
					return {
						threads: [],
						cursor: formatCursor(validity, opened.uidNext - 1),
						more: false,
					};
				}
				const after = lastUid(cursor, validity);
				const found = await client.search(
					{ uid: `${after + 1}:*` },
					{ uid: true },
				);
				const page = nextUids(
					found === false ? [] : (found ?? []),
					after,
					limit,
				);
				const read: MessageThread[] = [];
				for (const uid of page.uids) {
					const message = await client.fetchOne(
						String(uid),
						{ source: true },
						{ uid: true },
					);
					if (message === false || message.source === undefined) continue;
					const mail = await simpleParser(message.source);
					const sentAt = (mail.date ?? new Date()).getTime();
					read.push({
						id: formatCursor(validity, uid),
						subject: mail.subject?.trim() || null,
						messages: [
							{
								id: formatCursor(validity, uid),
								author: mail.from?.text || "Someone",
								text: (mail.text ?? "").trim(),
								sentAt,
							},
						],
						changedAt: sentAt,
					});
				}
				return {
					threads: read,
					cursor: formatCursor(validity, page.uids.at(-1) ?? after),
					more: page.more,
				};
			} finally {
				lock.release();
			}
		});

	const handlers: Handlers<MessagesProtocol> = {
		"messages.channels": async () => ({ channels: await channels() }),
		"messages.threads": ({ channel, cursor, limit, recent }) =>
			threads(channel, cursor, limit, recent),
		"messages.reply": () => {
			throw new ConnectorError(
				"error",
				"IMAP mail is read only: yaa cannot send replies over it",
			);
		},
	};

	return { authStatus, signIn, signOut, handlers };
};
