import type { JiraProtocol } from "@yaa/contracts/jira";
import type { Handlers } from "@yaa/contracts/server";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type Detection,
	type PluginContext,
} from "@yaa/plugin-api";
import * as z from "zod";
import {
	buildJql,
	normalizeSiteUrl,
	parseJiraComment,
	parseJiraError,
	parseJiraIssueDetail,
	parseJiraIssueSummary,
	parseJiraPriorities,
	parseJiraUsers,
	plainTextToAdf,
	resolveJiraKey,
} from "./parsers.ts";

const CONFIG_KEY = "config";
const TOKEN_KEY = "apiToken";
// How Jira Software types its Sprint field.
const SPRINT_FIELD_TYPE = "com.pyxis.greenhopper.jira:gh-sprint";

const storedConfigSchema = z.object({
	siteUrl: z.string(),
	apiBaseUrl: z.string().optional(),
	email: z.string(),
	accountId: z.string().optional(),
	displayName: z.string().optional(),
});

const tenantInfoSchema = z.object({
	cloudId: z.string().min(1),
});

const myselfSchema = z.object({
	accountId: z.string(),
	displayName: z.string(),
	emailAddress: z.string().optional(),
});

const searchResponseSchema = z.object({
	issues: z.array(z.unknown()),
});

const projectSchema = z.object({
	key: z.string(),
	name: z.string(),
});

const basicAuth = (email: string, token: string): string => {
	const bytes = new TextEncoder().encode(`${email}:${token}`);
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return `Basic ${btoa(binary)}`;
};

export const createJiraClient = ({
	secrets,
	storage,
}: Pick<PluginContext, "secrets" | "storage">) => {
	const readStored = async () => {
		const raw = await storage.get(CONFIG_KEY);
		const parsed = storedConfigSchema.safeParse(raw);
		if (!parsed.success) return undefined;
		return parsed.data;
	};

	const describeFetchError = (siteUrl: string, error: unknown): string => {
		const message = error instanceof Error ? error.message : String(error);
		const cause =
			error instanceof Error && "cause" in error ? error.cause : undefined;
		const causeMessage = cause instanceof Error ? cause.message : undefined;
		const detail =
			causeMessage && causeMessage !== message
				? `${message} (${causeMessage})`
				: message;
		return `Could not reach ${siteUrl}: ${detail}`;
	};

	const requestJson = async (
		siteUrl: string,
		email: string,
		token: string,
		path: string,
		init?: { method?: string; body?: unknown },
	): Promise<unknown> => {
		let response: Response;
		try {
			response = await fetch(`${siteUrl}${path}`, {
				method: init?.method ?? "GET",
				headers: {
					Authorization: basicAuth(email, token),
					Accept: "application/json",
					...(init?.body === undefined
						? {}
						: { "Content-Type": "application/json" }),
				},
				...(init?.body === undefined
					? {}
					: { body: JSON.stringify(init.body) }),
			});
		} catch (error) {
			throw new ConnectorError("error", describeFetchError(siteUrl, error));
		}
		const text = await response.text();
		if (!response.ok) {
			throw parseJiraError(
				response.status,
				text,
				response.headers.get("retry-after"),
			);
		}
		if (text.trim() === "") return {};
		return JSON.parse(text);
	};

	const gatewayBaseUrl = async (
		siteUrl: string,
	): Promise<string | undefined> => {
		try {
			const response = await fetch(`${siteUrl}/_edge/tenant_info`, {
				headers: { Accept: "application/json" },
			});
			if (!response.ok) return undefined;
			const parsed = tenantInfoSchema.safeParse(await response.json());
			if (!parsed.success) return undefined;
			return `https://api.atlassian.com/ex/jira/${encodeURIComponent(parsed.data.cloudId)}`;
		} catch {
			return undefined;
		}
	};

	const credentials = async () => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			throw new ConnectorError(
				"auth",
				`Operating system keyring is unavailable (${keyring.backend}).`,
			);
		}
		const config = await readStored();
		const token = await secrets.get(TOKEN_KEY);
		if (config === undefined || token === undefined) {
			throw new ConnectorError(
				"auth",
				"Jira Cloud is signed out. Connect in Settings > Connectors.",
			);
		}
		return {
			...config,
			apiBaseUrl: config.apiBaseUrl ?? config.siteUrl,
			token,
		};
	};

	// The id of the site's Sprint field, which is custom and so differs per
	// site, found once and kept until the next sign-in. A site without
	// Jira Software has none.
	let sprintField: Promise<string | undefined> | undefined;
	const sprintFieldOf = (siteUrl: string, email: string, token: string) => {
		sprintField ??= requestJson(siteUrl, email, token, "/rest/api/3/field")
			.then(
				(raw) =>
					z
						.array(
							z.object({
								id: z.string(),
								schema: z.object({ custom: z.string().optional() }).optional(),
							}),
						)
						.parse(raw)
						.find(({ schema }) => schema?.custom === SPRINT_FIELD_TYPE)?.id,
			)
			.catch((reason: unknown) => {
				sprintField = undefined;
				throw reason;
			});
		return sprintField;
	};

	const fetchIssue = async (key: string) => {
		const { siteUrl, apiBaseUrl, email, token } = await credentials();
		const raw = await requestJson(
			apiBaseUrl,
			email,
			token,
			`/rest/api/3/issue/${encodeURIComponent(key)}?expand=transitions`,
		);
		return parseJiraIssueDetail(raw, siteUrl);
	};

	const authStatus = async (): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			return {
				state: "signed-out",
				how: `Operating system keyring is unavailable (${keyring.backend}). Enable a keyring to connect Jira Cloud.`,
				details: { Keyring: keyring.backend },
			};
		}
		const config = await readStored();
		const token = await secrets.get(TOKEN_KEY);
		if (config === undefined || token === undefined) {
			return {
				state: "signed-out",
				how: "Enter your Jira Cloud site URL, email and API token to connect.",
			};
		}
		const account = config.displayName
			? `${config.displayName} (${config.email})`
			: config.email;
		return {
			state: "connected",
			account,
			details: {
				Site: config.siteUrl,
				Email: config.email,
			},
		};
	};

	const signIn = async (
		values: Readonly<Record<string, string>>,
	): Promise<ConnectorAuthStatus> => {
		const keyring = await secrets.status();
		if (!keyring.available) {
			throw new Error(
				`Operating system keyring is unavailable (${keyring.backend}). Cannot store a Jira token without encryption.`,
			);
		}
		const siteUrl = normalizeSiteUrl(values["siteUrl"] ?? "");
		const email = (values["email"] ?? "").trim();
		const token = (values["token"] ?? "").trim();
		if (email === "") throw new Error("Enter your Atlassian account email");
		if (token === "") throw new Error("Enter your Jira API token");

		// Verify credentials against the Jira site before storing anything.
		// Scoped Atlassian API tokens are rejected on <site>.atlassian.net and
		// must go through api.atlassian.com/ex/jira/<cloudId>.
		let apiBaseUrl = siteUrl;
		let myself: z.infer<typeof myselfSchema>;
		try {
			myself = myselfSchema.parse(
				await requestJson(apiBaseUrl, email, token, "/rest/api/3/myself"),
			);
		} catch (error) {
			if (!(error instanceof ConnectorError) || error.kind !== "auth") {
				throw error;
			}
			const gateway = await gatewayBaseUrl(siteUrl);
			if (gateway === undefined) throw error;
			apiBaseUrl = gateway;
			myself = myselfSchema.parse(
				await requestJson(apiBaseUrl, email, token, "/rest/api/3/myself"),
			);
		}
		sprintField = undefined;
		await secrets.set(TOKEN_KEY, token);
		await storage.set(CONFIG_KEY, {
			siteUrl,
			...(apiBaseUrl === siteUrl ? {} : { apiBaseUrl }),
			email,
			accountId: myself.accountId,
			displayName: myself.displayName,
		});
		return authStatus();
	};

	const signOut = async (): Promise<ConnectorAuthStatus> => {
		await secrets.delete(TOKEN_KEY);
		await storage.set(CONFIG_KEY, undefined);
		return {
			state: "signed-out",
			how: "Enter your Jira Cloud site URL, email and API token to connect.",
		};
	};

	const handlers: Handlers<JiraProtocol> = {
		"issues.resolveId": ({ input, prefix }) => ({
			key: resolveJiraKey(input, prefix),
		}),
		"issues.get": async ({ key }) => ({
			issue: await fetchIssue(key.trim().toUpperCase()),
		}),
		"jira.listIssues": async (scope) => {
			const { siteUrl, apiBaseUrl, email, token } = await credentials();
			const jql = buildJql(scope);
			if (jql === undefined) {
				throw new ConnectorError(
					"error",
					"Choose project keys, a parent or JQL for the project",
				);
			}
			const sprintField = await sprintFieldOf(apiBaseUrl, email, token);
			const raw = searchResponseSchema.parse(
				await requestJson(apiBaseUrl, email, token, "/rest/api/3/search/jql", {
					method: "POST",
					body: {
						jql,
						maxResults: 100,
						fields: [
							"summary",
							"description",
							"status",
							"assignee",
							"reporter",
							"issuetype",
							"priority",
							"labels",
							...(sprintField === undefined ? [] : [sprintField]),
						],
					},
				}),
			);
			return {
				issues: raw.issues.map((item) => parseJiraIssueSummary(item, siteUrl)),
			};
		},
		"jira.comment": async ({ key, body }) => {
			const { apiBaseUrl, email, token } = await credentials();
			const raw = await requestJson(
				apiBaseUrl,
				email,
				token,
				`/rest/api/3/issue/${encodeURIComponent(key)}/comment`,
				{
					method: "POST",
					body: { body: plainTextToAdf(body) },
				},
			);
			return { comment: parseJiraComment(raw) };
		},
		"jira.transition": async ({ key, transitionId }) => {
			const { apiBaseUrl, email, token } = await credentials();
			await requestJson(
				apiBaseUrl,
				email,
				token,
				`/rest/api/3/issue/${encodeURIComponent(key)}/transitions`,
				{
					method: "POST",
					body: { transition: { id: transitionId } },
				},
			);
			return { issue: await fetchIssue(key) };
		},
		"jira.assign": async ({ key, accountId }) => {
			const { apiBaseUrl, email, token } = await credentials();
			await requestJson(
				apiBaseUrl,
				email,
				token,
				`/rest/api/3/issue/${encodeURIComponent(key)}/assignee`,
				{
					method: "PUT",
					body: { accountId },
				},
			);
			return { issue: await fetchIssue(key) };
		},
		"jira.edit": async ({ key, title, priority }) => {
			const { apiBaseUrl, email, token } = await credentials();
			await requestJson(
				apiBaseUrl,
				email,
				token,
				`/rest/api/3/issue/${encodeURIComponent(key)}`,
				{
					method: "PUT",
					body: {
						fields: {
							...(title === undefined ? {} : { summary: title }),
							...(priority === undefined
								? {}
								: { priority: { name: priority } }),
						},
					},
				},
			);
			return { issue: await fetchIssue(key) };
		},
		"jira.priorities": async ({ key }) => {
			const { apiBaseUrl, email, token } = await credentials();
			return {
				priorities: parseJiraPriorities(
					await requestJson(
						apiBaseUrl,
						email,
						token,
						`/rest/api/3/issue/${encodeURIComponent(key)}/editmeta`,
					),
				),
			};
		},
		"jira.searchUsers": async ({ query, projectKey }) => {
			const { apiBaseUrl, email, token } = await credentials();
			const search = new URLSearchParams({ query, maxResults: "20" });
			if (projectKey) search.set("project", projectKey);
			const path = projectKey
				? `/rest/api/3/user/assignable/search?${search.toString()}`
				: `/rest/api/3/user/search?${search.toString()}`;
			const raw = await requestJson(apiBaseUrl, email, token, path);
			return { users: parseJiraUsers(raw) };
		},
		"jira.listProjects": async () => {
			const { apiBaseUrl, email, token } = await credentials();
			const raw = await requestJson(
				apiBaseUrl,
				email,
				token,
				"/rest/api/3/project/search?maxResults=100",
			);
			const parsed = z.object({ values: z.array(projectSchema) }).parse(raw);
			return { projects: parsed.values };
		},
	};

	return {
		detect: async (): Promise<Detection> => ({
			installed: true,
			version: "REST v3",
		}),
		authStatus,
		signIn,
		signOut,
		handlers,
	};
};
