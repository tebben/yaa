import type {
	MessageChannel,
	MessagesProtocol,
	ThreadPage,
} from "@yaa/contracts/messages";
import type { Handlers } from "@yaa/contracts/server";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type PluginBackend,
} from "@yaa/plugin-api";
import * as z from "zod";
import {
	channelThread,
	INBOX,
	mailPage,
	mailThread,
	messagesPage,
	needsAdminConsent,
	parseTeamChannel,
	teamChannelId,
	threadsAfter,
} from "./graph.ts";

type Context = Parameters<PluginBackend["activate"]>[0];

const GRAPH = "https://graph.microsoft.com/v1.0";
const LOGIN = "https://login.microsoftonline.com";
// What a user may consent to themselves: their profile, the teams and
// channels they are in, posting in them, and their mail.
const BASE_SCOPES =
	"offline_access User.Read Team.ReadBasic.All Channel.ReadBasic.All ChannelMessage.Send Mail.Read Mail.Send";
// Reading channel messages, which needs the tenant admin's consent.
const CHANNEL_SCOPES =
	"offline_access https://graph.microsoft.com/ChannelMessage.Read.All";
const REFRESH_KEY = "refreshToken";
const CONFIG_KEY = "config";
// Pages of channel posts read to find what changed since a cursor.
const CHANNEL_PAGES = 10;

export const ADMIN_CONSENT =
	"Reading Teams channel messages needs the ChannelMessage.Read.All permission, which your tenant's admin must grant to your app registration. Ask them to grant admin consent for it, then sync again. Outlook mail and posting replies work without it.";

const config = z.object({
	clientId: z.string().min(1),
	tenant: z.string().min(1),
	account: z.string().optional(),
});

const deviceCode = z.object({
	device_code: z.string(),
	user_code: z.string(),
	verification_uri: z.string(),
	expires_in: z.number(),
	interval: z.number().default(5),
});

const token = z.object({
	access_token: z.string(),
	refresh_token: z.string().optional(),
	expires_in: z.number(),
});

const tokenError = z.object({
	error: z.string(),
	error_description: z.string().default(""),
});

const HOW =
	"Enter the client id of an app registration in your Microsoft Entra tenant (a public client, with device code flow allowed), then sign in with the code yaa shows.";

type Pending = {
	code: string;
	url: string;
	expiresAt: number;
	problem: string | null;
};

// Microsoft 365 through Graph (docs/spec/04-connectors.md, Messages): device
// code sign-in with the user's own app registration, the refresh token in
// the OS keyring, Teams channels and the Outlook inbox as channels.
export const createMicrosoft365 = ({ secrets, storage, log }: Context) => {
	let pending: Pending | null = null;
	const access = new Map<string, { token: string; until: number }>();

	const stored = async () => {
		const parsed = config.safeParse(await storage.get(CONFIG_KEY));
		return parsed.success ? parsed.data : undefined;
	};

	const tokenRequest = async (tenant: string, body: Record<string, string>) => {
		const response = await fetch(
			`${LOGIN}/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
			{
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams(body),
			},
		);
		const raw: unknown = await response.json();
		if (response.ok) return token.parse(raw);
		const failed = tokenError.parse(raw);
		return failed;
	};

	// An access token for these scopes, from the refresh token, which
	// Microsoft may replace with a new one.
	const accessToken = async (scopes: string) => {
		const cached = access.get(scopes);
		if (cached !== undefined && cached.until > Date.now()) return cached.token;
		const settings = await stored();
		const refresh = await secrets.get(REFRESH_KEY);
		if (settings === undefined || refresh === undefined) {
			throw new ConnectorError(
				"auth",
				"Microsoft 365 is signed out. Sign in from Settings › Connectors.",
			);
		}
		const answer = await tokenRequest(settings.tenant, {
			grant_type: "refresh_token",
			client_id: settings.clientId,
			refresh_token: refresh,
			scope: scopes,
		});
		if ("error" in answer) {
			if (needsAdminConsent(answer.error_description)) {
				throw new ConnectorError("error", ADMIN_CONSENT);
			}
			throw new ConnectorError(
				"auth",
				`Microsoft 365 refused the sign-in: ${answer.error_description || answer.error}. Sign in again from Settings › Connectors.`,
			);
		}
		if (answer.refresh_token !== undefined) {
			await secrets.set(REFRESH_KEY, answer.refresh_token);
		}
		access.set(scopes, {
			token: answer.access_token,
			until: Date.now() + (answer.expires_in - 60) * 1000,
		});
		return answer.access_token;
	};

	const graph = async (
		path: string,
		{
			scopes = BASE_SCOPES,
			method = "GET",
			body,
			headers = {},
		}: {
			scopes?: string;
			method?: string;
			body?: unknown;
			headers?: Record<string, string>;
		} = {},
	): Promise<unknown> => {
		const url = path.startsWith("https://") ? path : `${GRAPH}${path}`;
		const response = await fetch(url, {
			method,
			headers: {
				Authorization: `Bearer ${await accessToken(scopes)}`,
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
				...headers,
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
		if (response.status === 429) {
			const after = Number(response.headers.get("Retry-After") ?? "30");
			throw new ConnectorError(
				"rate-limit",
				"Microsoft Graph asks to wait",
				after * 1000,
			);
		}
		if (response.status === 401) {
			access.delete(scopes);
			throw new ConnectorError("auth", "Microsoft Graph refused the token");
		}
		if (response.status === 403 && scopes === CHANNEL_SCOPES) {
			throw new ConnectorError("error", ADMIN_CONSENT);
		}
		if (response.status === 404) {
			throw new ConnectorError("not-found", `Microsoft Graph has no ${path}`);
		}
		if (!response.ok) {
			throw new ConnectorError(
				"error",
				`Microsoft Graph answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
			);
		}
		return response.status === 202 || response.status === 204
			? {}
			: response.json();
	};

	// Asks Microsoft for the token while the user signs in at the page.
	const awaitDevice = async (
		settings: z.infer<typeof config>,
		code: z.infer<typeof deviceCode>,
		mine: Pending,
	) => {
		let interval = code.interval;
		while (pending === mine && Date.now() < mine.expiresAt) {
			await new Promise((resolve) => setTimeout(resolve, interval * 1000));
			const answer = await tokenRequest(settings.tenant, {
				grant_type: "urn:ietf:params:oauth:grant-type:device_code",
				client_id: settings.clientId,
				device_code: code.device_code,
			});
			if (!("error" in answer)) {
				if (answer.refresh_token === undefined) {
					mine.problem = "Microsoft gave no refresh token";
					return;
				}
				await secrets.set(REFRESH_KEY, answer.refresh_token);
				access.clear();
				const me = z
					.object({
						displayName: z.string().nullable(),
						userPrincipalName: z.string(),
					})
					.parse(await graph("/me?$select=displayName,userPrincipalName"));
				await storage.set(CONFIG_KEY, {
					...settings,
					account: me.displayName
						? `${me.displayName} (${me.userPrincipalName})`
						: me.userPrincipalName,
				});
				pending = null;
				return;
			}
			if (answer.error === "authorization_pending") continue;
			if (answer.error === "slow_down") {
				interval += 5;
				continue;
			}
			mine.problem = needsAdminConsent(answer.error_description)
				? "Your tenant's admin must approve this app registration before you can sign in with it."
				: answer.error === "expired_token"
					? "The code expired. Sign in again."
					: `Microsoft refused the sign-in: ${answer.error_description || answer.error}`;
			return;
		}
	};

	const authStatus = async (): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			return {
				state: "signed-out",
				how: `The operating system keyring is unavailable (${keyring.backend}). Enable one to sign in to Microsoft 365.`,
			};
		}
		const settings = await stored();
		if (
			settings?.account !== undefined &&
			(await secrets.get(REFRESH_KEY)) !== undefined
		) {
			return {
				state: "connected",
				account: settings.account,
				details: { Tenant: settings.tenant, "Client id": settings.clientId },
			};
		}
		if (pending !== null && pending.problem !== null) {
			return { state: "signed-out", how: pending.problem };
		}
		if (pending !== null && pending.expiresAt > Date.now()) {
			return {
				state: "signed-out",
				how: "Waiting for you to sign in at Microsoft's page.",
				device: {
					code: pending.code,
					url: pending.url,
					expiresAt: pending.expiresAt,
				},
			};
		}
		return { state: "signed-out", how: HOW };
	};

	const signIn = async (
		values: Readonly<Record<string, string>>,
	): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			throw new Error(
				`The operating system keyring is unavailable (${keyring.backend}), so yaa cannot keep the sign-in.`,
			);
		}
		const settings = config.parse({
			clientId: (values["clientId"] ?? "").trim(),
			tenant: (values["tenant"] ?? "").trim() || "organizations",
		});
		const response = await fetch(
			`${LOGIN}/${encodeURIComponent(settings.tenant)}/oauth2/v2.0/devicecode`,
			{
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({
					client_id: settings.clientId,
					scope: BASE_SCOPES,
				}),
			},
		);
		const raw: unknown = await response.json();
		if (!response.ok) {
			const failed = tokenError.parse(raw);
			throw new Error(
				`Microsoft refused the app registration: ${failed.error_description || failed.error}`,
			);
		}
		const code = deviceCode.parse(raw);
		await secrets.delete(REFRESH_KEY);
		await storage.set(CONFIG_KEY, settings);
		access.clear();
		const mine: Pending = {
			code: code.user_code,
			url: code.verification_uri,
			expiresAt: Date.now() + code.expires_in * 1000,
			problem: null,
		};
		pending = mine;
		awaitDevice(settings, code, mine).catch((error: unknown) => {
			mine.problem = error instanceof Error ? error.message : String(error);
			log.warn("Microsoft 365 sign-in failed", { error: mine.problem });
		});
		return authStatus();
	};

	const signOut = async (): Promise<ConnectorAuthStatus> => {
		pending = null;
		access.clear();
		await secrets.delete(REFRESH_KEY);
		await storage.set(CONFIG_KEY, undefined);
		return { state: "signed-out", how: HOW };
	};

	const channels = async (): Promise<MessageChannel[]> => {
		const teams = z
			.object({
				value: z.array(z.object({ id: z.string(), displayName: z.string() })),
			})
			.parse(await graph("/me/joinedTeams?$select=id,displayName")).value;
		const perTeam = await Promise.all(
			teams.map(async (team) =>
				z
					.object({
						value: z.array(
							z.object({
								id: z.string(),
								displayName: z.string(),
								webUrl: z.string().nullable().optional(),
							}),
						),
					})
					.parse(
						await graph(
							`/teams/${encodeURIComponent(team.id)}/channels?$select=id,displayName,webUrl`,
						),
					)
					.value.map(
						(channel): MessageChannel => ({
							id: teamChannelId(team.id, channel.id),
							name: `${team.displayName} › ${channel.displayName}`,
							kind: "chat",
							canReply: true,
							...(channel.webUrl == null ? {} : { url: channel.webUrl }),
						}),
					),
			),
		);
		return [
			...perTeam.flat(),
			{ id: INBOX, name: "Outlook › Inbox", kind: "mail", canReply: true },
		];
	};

	const channelPath = (id: string) => {
		const parsed = parseTeamChannel(id);
		if (parsed === null) {
			throw new ConnectorError("not-found", `There is no channel ${id}`);
		}
		return `/teams/${encodeURIComponent(parsed.team)}/channels/${encodeURIComponent(parsed.channel)}`;
	};

	// Graph lists a channel's posts by when their thread last changed,
	// newest first, so a page after the cursor is read back from the top.
	const channelThreads = async (
		channel: string,
		cursor: string | null,
		limit: number,
		recent: boolean,
	): Promise<ThreadPage> => {
		const since = cursor === null ? -1 : Number(cursor);
		const found = [];
		let next: string | undefined =
			`${channelPath(channel)}/messages?$top=${recent ? 1 : 50}&$expand=replies`;
		for (let page = 0; next !== undefined && page < CHANNEL_PAGES; page += 1) {
			const read = messagesPage.parse(
				await graph(next, { scopes: CHANNEL_SCOPES }),
			);
			const threads = read.value
				.map(channelThread)
				.filter((thread) => thread !== null);
			found.push(...threads);
			if (recent) {
				return {
					threads: [],
					cursor: String(threads[0]?.changedAt ?? Date.now()),
					more: false,
				};
			}
			const older = threads.some(({ changedAt }) => changedAt <= since);
			next = older ? undefined : read["@odata.nextLink"];
		}
		return threadsAfter(found, cursor, limit);
	};

	const MAIL_SELECT = "$select=id,subject,from,receivedDateTime,body,webLink";
	const TEXT_BODY = { Prefer: 'outlook.body-content-type="text"' };

	// The inbox's mail received after the cursor, a time, oldest first.
	const mailThreads = async (
		cursor: string | null,
		limit: number,
		recent: boolean,
	): Promise<ThreadPage> => {
		if (recent) {
			const newest = mailPage.parse(
				await graph(
					`/me/mailFolders/inbox/messages?$top=1&$orderby=receivedDateTime desc&${MAIL_SELECT}`,
					{ headers: TEXT_BODY },
				),
			).value[0];
			return {
				threads: [],
				cursor: newest?.receivedDateTime ?? new Date().toISOString(),
				more: false,
			};
		}
		const filter =
			cursor === null ? "" : `$filter=receivedDateTime gt ${cursor}&`;
		const read = mailPage.parse(
			await graph(
				`/me/mailFolders/inbox/messages?${filter}$orderby=receivedDateTime asc&$top=${limit}&${MAIL_SELECT}`,
				{ headers: TEXT_BODY },
			),
		);
		return {
			threads: read.value.map(mailThread),
			cursor: read.value.at(-1)?.receivedDateTime ?? cursor,
			more: read["@odata.nextLink"] !== undefined,
		};
	};

	const handlers: Handlers<MessagesProtocol> = {
		"messages.channels": async () => ({ channels: await channels() }),
		"messages.threads": ({ channel, cursor, limit, recent }) =>
			channel === INBOX
				? mailThreads(cursor, limit, recent)
				: channelThreads(channel, cursor, limit, recent),
		async "messages.reply"({ channel, thread, text }) {
			if (channel === INBOX) {
				await graph(`/me/messages/${encodeURIComponent(thread)}/reply`, {
					method: "POST",
					body: { comment: text },
				});
				return { message: `${thread}/reply/${Date.now()}` };
			}
			const sent = z.object({ id: z.string() }).parse(
				await graph(
					`${channelPath(channel)}/messages/${encodeURIComponent(thread)}/replies`,
					{
						method: "POST",
						body: { body: { contentType: "text", content: text } },
					},
				),
			);
			return { message: sent.id };
		},
	};

	return { authStatus, signIn, signOut, handlers };
};
